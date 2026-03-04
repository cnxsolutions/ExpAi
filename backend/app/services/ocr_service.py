"""
Module 1 — OCR Structuré avec cache SHA256 + resize image.

Optimisations coût OpenAI :
  1. SHA256 image cache  → 0 appel API si même image re-scannée
  2. Resize max 1024px   → réduit la taille base64 (~50% tokens image)
  3. detail: low          → ~85 tokens fixes (déjà en place)

Flow: image_bytes → hash → cache hit? → resize → OpenAI → cache store
"""

import io
import json
import re
import base64
import hashlib
import logging

from openai import OpenAI
from supabase import Client

from app.config import settings
from app.schemas.colis import ColisOCR

log = logging.getLogger(__name__)

MAX_IMAGE_PX = 1536  # higher res for dense label text

SYSTEM_PROMPT = """Tu es un expert en lecture de bordereaux de livraison colis (Colissimo, Chronopost, DPD, UPS, FedEx, Mondial Relay, etc.).
Tu dois extraire UNIQUEMENT les informations du DESTINATAIRE (la personne qui va RECEVOIR le colis).
NE PAS extraire les informations de l'expéditeur.

Règles d'extraction :
- Le destinataire est généralement dans la GRANDE ÉTIQUETTE en bas, ou dans le bloc marqué "DESTINATAIRE", "À", "DELIVER TO", "SHIP TO"
- L'expéditeur est en HAUT ou dans un bloc plus petit ("EXPÉDITEUR", "DE", "FROM", "RETOUR")
- Si le bordereau a plusieurs blocs, prendre celui avec la plus grande police ou explicitement marqué destinataire
- nom : prénom + nom complet du destinataire (ou raison sociale si entreprise)
- adresse : numéro + rue uniquement (PAS le CP ni la ville)
- code_postal : 5 chiffres exacts, issu de l'adresse du DESTINATAIRE
- ville : ville du DESTINATAIRE uniquement
- telephone : numéro de téléphone du destinataire si présent (format libre)
- instructions : créneau horaire, "laisser au gardien", "code porte", "sonnette", ou toute instruction de livraison

Règle critique : si tu vois deux blocs adresse, prendre celui DU DESTINATAIRE, pas de l'expéditeur.
Si un champ est absent ou illisible, retourner une chaîne vide ("").
Répondre UNIQUEMENT en JSON valide, sans texte avant ou après."""

USER_PROMPT = """Analyse ce bordereau de livraison.
Extrait les données du DESTINATAIRE (pas de l'expéditeur).
Format de réponse JSON strict :
{
  "nom": "Prénom Nom ou Raison sociale",
  "adresse": "numéro et rue uniquement",
  "code_postal": "XXXXX",
  "ville": "NOM VILLE",
  "telephone": "",
  "instructions": ""
}"""


# ── Helpers ──────────────────────────────────────────────────────────────────

def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _resize_image(image_bytes: bytes) -> bytes:
    """Resize image so longest side ≤ MAX_IMAGE_PX. Returns JPEG bytes."""
    try:
        from PIL import Image
        img = Image.open(io.BytesIO(image_bytes))

        # Convert to RGB (handles PNG with alpha, WEBP, etc.)
        if img.mode not in ("RGB", "L"):
            img = img.convert("RGB")

        w, h = img.size
        if max(w, h) > MAX_IMAGE_PX:
            ratio = MAX_IMAGE_PX / max(w, h)
            img = img.resize((int(w * ratio), int(h * ratio)), Image.LANCZOS)

        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=82, optimize=True)
        resized = buf.getvalue()
        log.debug(
            "Image resized: %d KB → %d KB",
            len(image_bytes) // 1024,
            len(resized) // 1024,
        )
        return resized
    except Exception as e:
        log.warning("Resize failed (%s), using original", e)
        return image_bytes


def _parse_ocr_response(raw_text: str) -> ColisOCR:
    """Parse raw JSON text from OpenAI into a ColisOCR object."""
    raw_text = re.sub(r"```(?:json)?", "", raw_text).strip()
    try:
        data = json.loads(raw_text)
    except json.JSONDecodeError as e:
        raise ValueError(f"OCR response is not valid JSON: {e}\nRaw: {raw_text}") from e

    cp = data.get("code_postal", "")
    if cp and not re.fullmatch(r"\d{5}", cp.strip()):
        data["code_postal"] = ""

    return ColisOCR(
        nom=data.get("nom", ""),
        adresse=data.get("adresse", ""),
        code_postal=data.get("code_postal", "").strip(),
        ville=data.get("ville", ""),
        instructions=data.get("instructions", ""),
        telephone=data.get("telephone", ""),
    )


# ── Main public function ──────────────────────────────────────────────────────

def extract_from_image(
    image_bytes: bytes,
    openai_key: str | None = None,
    sb: Client | None = None,
) -> ColisOCR:
    """
    Extract structured data from a bordereau image.

    Args:
        image_bytes: raw image bytes (JPEG / PNG / WEBP)
        openai_key: optional per-tenant OpenAI key override
        sb: Supabase client for cache access (optional, degrades gracefully)

    Returns:
        ColisOCR with extracted fields

    Cost optimizations applied:
        • SHA256 cache → skip API if image was already processed
        • Image resize to ≤1024px → smaller base64 payload
        • detail:low → fixed ~85 image tokens
    """
    img_hash = _sha256(image_bytes)

    # ── 1. Cache lookup ─────────────────────────────────────────────────────────
    if sb:
        try:
            cached = sb.table("ocr_cache").select("result_json").eq(
                "image_hash", img_hash
            ).maybe_single().execute()

            if cached and cached.data:
                log.info("OCR cache HIT for hash %s", img_hash[:12])
                return _parse_ocr_response(cached.data["result_json"])
        except Exception as e:
            log.warning("OCR cache lookup failed: %s", e)

    # ── 2. Resize image ─────────────────────────────────────────────────────────
    compressed = _resize_image(image_bytes)
    b64_image = base64.b64encode(compressed).decode("utf-8")

    # ── 3. OpenAI Vision call ───────────────────────────────────────────────────
    client = OpenAI(api_key=openai_key or settings.OPENAI_API_KEY)

    response = client.chat.completions.create(
        model=settings.OPENAI_MODEL,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": USER_PROMPT},
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:image/jpeg;base64,{b64_image}",
                            "detail": "high",  # needed for dense label text
                        },
                    },
                ],
            },
        ],
        max_tokens=600,
        temperature=0,
    )

    raw_text = response.choices[0].message.content or ""
    log.info(
        "OCR API call — model: %s, tokens: %s",
        settings.OPENAI_MODEL,
        response.usage.total_tokens if response.usage else "?",
    )

    result = _parse_ocr_response(raw_text)

    # ── 4. Store in cache ───────────────────────────────────────────────────────
    if sb:
        try:
            sb.table("ocr_cache").insert({
                "image_hash": img_hash,
                "result_json": raw_text,
            }).execute()
            log.info("OCR result cached for hash %s", img_hash[:12])
        except Exception as e:
            log.warning("OCR cache store failed: %s", e)

    return result
