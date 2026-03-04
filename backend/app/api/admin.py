"""
Admin API - Supabase SDK based endpoints.
"""

from fastapi import APIRouter, Depends, HTTPException, Header
from supabase import create_client

from app.config import settings
from app.middleware.auth import CurrentUser, require_role
from app.schemas.admin import CreateLivreurRequest
from app.supabase_client import get_supabase_admin

router = APIRouter(prefix='/api/admin', tags=['admin'])


def _check_platform_key(x_platform_key: str = Header(...)):
    if not settings.PLATFORM_API_KEY or x_platform_key != settings.PLATFORM_API_KEY:
        raise HTTPException(status_code=403, detail='Invalid platform API key')


@router.get('/tenants', dependencies=[Depends(require_role('admin'))])
def list_tenants():
    raise HTTPException(status_code=403, detail='Use Supabase dashboard for cross-tenant management')


@router.post('/tenants', status_code=201)
def create_tenant(
    name: str,
    slug: str,
    admin_email: str,
    admin_password: str,
    _: str = Depends(_check_platform_key),
):
    sb = get_supabase_admin()

    existing = sb.table('tenants').select('id').eq('slug', slug).maybe_single().execute()
    if existing.data:
        raise HTTPException(status_code=409, detail='Tenant slug already exists')

    tenant_res = sb.table('tenants').insert({'name': name, 'slug': slug}).execute()
    if not tenant_res.data:
        raise HTTPException(status_code=500, detail='Failed to create tenant')

    tenant = tenant_res.data[0]
    tenant_id = tenant['id']

    sb_admin = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY)
    try:
        res = sb_admin.auth.admin.create_user({
            'email': admin_email,
            'password': admin_password,
            'email_confirm': True,
            'app_metadata': {'tenant_id': tenant_id, 'role': 'admin'},
        })
        supabase_uid = str(res.user.id)
    except Exception as e:
        sb.table('tenants').delete().eq('id', tenant_id).execute()
        raise HTTPException(status_code=400, detail=f'Supabase user creation failed: {e}')

    sb.table('users').insert({
        'id': supabase_uid,
        'tenant_id': tenant_id,
        'email': admin_email,
        'role': 'admin',
        'nom': 'Admin',
    }).execute()

    return {'tenant_id': tenant_id, 'slug': slug, 'admin_email': admin_email}


@router.patch('/tenants/{tenant_id}/depot')
def set_depot(
    tenant_id: str,
    lat: float,
    lng: float,
    current_user: CurrentUser = Depends(require_role('admin')),
):
    if str(current_user.tenant_id) != tenant_id:
        raise HTTPException(status_code=403, detail='Can only update your own tenant')
    if not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
        raise HTTPException(status_code=422, detail='Invalid GPS coordinates')

    sb = get_supabase_admin()
    res = sb.table('tenants').update({'depot_lat': lat, 'depot_lng': lng}).eq('id', tenant_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail='Tenant not found')
    return {'status': 'ok', 'lat': lat, 'lng': lng}


@router.get('/livreurs')
def list_livreurs(current_user: CurrentUser = Depends(require_role('admin'))):
    sb = get_supabase_admin()
    users = (
        sb.table('users')
        .select('id, nom, email, role, created_at')
        .eq('tenant_id', str(current_user.tenant_id))
        .eq('role', 'livreur')
        .execute()
    )

    result = []
    for u in (users.data or []):
        t_res = (
            sb.table('tournees')
            .select('id, statut')
            .eq('livreur_id', u['id'])
            .eq('tenant_id', str(current_user.tenant_id))
            .execute()
        )
        tournees = t_res.data or []
        done = [t for t in tournees if t.get('statut') in ('done', 'completed')]
        en_cours = any(t.get('statut') in ('in_progress', 'ready') for t in tournees)

        delivered_count = 0
        tournee_ids = [t['id'] for t in tournees if t.get('id')]
        if tournee_ids:
            links_res = (
                sb.table('tournee_colis')
                .select('colis:colis_id(statut)')
                .in_('tournee_id', tournee_ids)
                .execute()
            )
            for link in (links_res.data or []):
                colis = link.get('colis') or {}
                if colis.get('statut') == 'delivered':
                    delivered_count += 1

        result.append({
            **u,
            'stats': {
                'tournees': len(tournees),
                'tournees_done': len(done),
                'colis_livres': delivered_count,
                'en_cours': en_cours,
            },
        })

    return result


@router.post('/livreurs', status_code=201)
def create_livreur(
    body: CreateLivreurRequest,
    current_user: CurrentUser = Depends(require_role('admin')),
):
    nom = body.nom.strip()
    email = str(body.email).strip().lower()
    password = body.password

    sb = get_supabase_admin()
    try:
        res = sb.auth.admin.create_user({
            'email': email,
            'password': password,
            'email_confirm': True,
            'app_metadata': {
                'tenant_id': str(current_user.tenant_id),
                'role': 'livreur',
            },
        })
        uid = str(res.user.id)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f'Creation Supabase Auth echouee: {e}')

    sb.table('users').insert({
        'id': uid,
        'tenant_id': str(current_user.tenant_id),
        'email': email,
        'role': 'livreur',
        'nom': nom,
    }).execute()

    return {'id': uid, 'email': email, 'nom': nom, 'role': 'livreur'}
