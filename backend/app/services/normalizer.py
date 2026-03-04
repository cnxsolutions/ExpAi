"""
Module 2 — Normalisation Adresse avec cache Supabase.

Optimisations coût OpenAI :
  1. Cache text par clé composite (adresse+cp+ville) → 0 appel si déjà normalisé
  2. Fallback regex léger → évite un appel pour les adresses déjà propres
  3. Prompt minimaliste pour réduire les tokens

Flow: (adresse, cp, ville) → cache hit? → règles rapides? → OpenAI → cache store
"""

import json
import re
import logging

from openai import OpenAI
from supabase import Client

from app.config import settings
from app.schemas.colis import AdresseNormalisee

log = logging.getLogger(__name__)

SYSTEM_PROMPT = """Tu es un normalisateur d'adresse française.
Corrige les fautes évidentes dues à l'OCR (lettres mal lues, espaces manquants, accents).
Ne modifie pas le sens ni les numéros.
Réponds uniquement en JSON strict, sans texte avant ou après :

{
  "adresse_normalisee": "",
  "code_postal": "",
  "ville": ""
}"""

# Regex: adresse déjà propre (chiffre + mots, aucun caractère suspect)
_CLEAN_ADDR_RE = re.compile(r"^\d+\s+[\w\séàèùâêîôûçäëïöü'\-,]+$", re.IGNORECASE)


def _cache_key(adresse: str, code_postal: str, ville: str) -> str:
    """Deterministic key for the normalizer cache."""
    return f"{adresse.strip().lower()}||{code_postal.strip()}||{ville.strip().lower()}"


def _is_already_clean(adresse: str, code_postal: str, ville: str) -> bool:
    """Fast heuristic: skip OpenAI if the address already looks clean."""
    cp_ok = bool(re.fullmatch(r"\d{5}", code_postal.strip()))
    addr_ok = bool(_CLEAN_ADDR_RE.match(adresse.strip()))
    ville_ok = len(ville.strip()) >= 2
    return cp_ok and addr_ok and ville_ok


def normalize_address(
    adresse: str,
    code_postal: str,
    ville: str,
    openai_key: str | None = None,
    sb: Client | None = None,
) -> AdresseNormalisee:
    """
    Normalize an address extracted by OCR.

    Args:
        adresse, code_postal, ville: raw OCR output
        openai_key: optional per-tenant key override
        sb: Supabase client for cache (optional, degrades gracefully)

    Cost optimizations:
        • Text cache by (adresse+cp+ville) composite key
        • Fast regex pre-check → skip OpenAI if already clean
    """
    # ── 1. Fast path: already clean → skip OpenAI ──────────────────────────────
    if _is_already_clean(adresse, code_postal, ville):
        log.debug("Address pre-check PASS — skipping OpenAI normalizer")
        return AdresseNormalisee(
            adresse_normalisee=adresse.strip(),
            code_postal=code_postal.strip(),
            ville=ville.strip(),
        )

    key = _cache_key(adresse, code_postal, ville)

    # ── 2. Cache lookup ─────────────────────────────────────────────────────────
    if sb:
        try:
            cached = sb.table("normalizer_cache").select("result_json").eq(
                "cache_key", key
            ).maybe_single().execute()

            if cached and cached.data:
                log.info("Normalizer cache HIT")
                data = json.loads(cached.data["result_json"])
                return AdresseNormalisee(
                    adresse_normalisee=data.get("adresse_normalisee", adresse),
                    code_postal=data.get("code_postal", code_postal).strip(),
                    ville=data.get("ville", ville),
                )
        except Exception as e:
            log.warning("Normalizer cache lookup failed: %s", e)

    # ── 3. OpenAI call ──────────────────────────────────────────────────────────
    client = OpenAI(api_key=openai_key or settings.OPENAI_API_KEY)
    user_msg = f"Adresse: {adresse}\nCode postal: {code_postal}\nVille: {ville}"

    try:
        response = client.chat.completions.create(
            model=settings.OPENAI_MODEL,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_msg},
            ],
            max_tokens=150,
            temperature=0,
        )
        raw = (response.choices[0].message.content or "").strip()
        raw = re.sub(r"```(?:json)?", "", raw).strip()
        data = json.loads(raw)
    except Exception as e:
        log.warning("Normalizer OpenAI failed (%s), using raw values", e)
        return AdresseNormalisee(
            adresse_normalisee=adresse,
            code_postal=code_postal,
            ville=ville,
        )

    result = AdresseNormalisee(
        adresse_normalisee=data.get("adresse_normalisee", adresse),
        code_postal=data.get("code_postal", code_postal).strip(),
        ville=data.get("ville", ville),
    )

    # ── 4. Store in cache ───────────────────────────────────────────────────────
    if sb:
        try:
            sb.table("normalizer_cache").insert({
                "cache_key": key,
                "result_json": json.dumps({
                    "adresse_normalisee": result.adresse_normalisee,
                    "code_postal": result.code_postal,
                    "ville": result.ville,
                }),
            }).execute()
        except Exception as e:
            log.warning("Normalizer cache store failed: %s", e)

    return result
