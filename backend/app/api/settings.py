"""
Settings API - user and tenant settings.
"""

from fastapi import APIRouter, Depends, HTTPException

from app.middleware.auth import CurrentUser, get_current_user, require_role
from app.schemas.settings import ProfilePatch, TenantSettingsPatch, UserSettingsPatch
from app.supabase_client import get_supabase_admin

router = APIRouter(prefix='/api/settings', tags=['settings'])


def _sb():
    return get_supabase_admin()


@router.get('')
def get_user_settings(current_user: CurrentUser = Depends(get_current_user)):
    sb = _sb()
    res = sb.table('user_settings').select('*').eq('user_id', str(current_user.id)).maybe_single().execute()
    if res and res.data:
        return res.data

    sb.table('user_settings').upsert({'user_id': str(current_user.id)}, on_conflict='user_id').execute()
    created = sb.table('user_settings').select('*').eq('user_id', str(current_user.id)).maybe_single().execute()
    return created.data or {}


@router.patch('')
def update_user_settings(
    body: UserSettingsPatch,
    current_user: CurrentUser = Depends(get_current_user),
):
    sb = _sb()
    patch = body.to_patch()
    if not patch:
        raise HTTPException(status_code=400, detail='Aucun champ modifiable')

    sb.table('user_settings').upsert({'user_id': str(current_user.id), **patch}, on_conflict='user_id').execute()
    updated = sb.table('user_settings').select('*').eq('user_id', str(current_user.id)).maybe_single().execute()
    return updated.data or {}


@router.get('/tenant')
def get_tenant_settings(current_user: CurrentUser = Depends(require_role('admin'))):
    sb = _sb()
    res = sb.table('tenant_settings').select('*').eq('tenant_id', str(current_user.tenant_id)).maybe_single().execute()
    if res and res.data:
        return res.data

    sb.table('tenant_settings').upsert({'tenant_id': str(current_user.tenant_id)}, on_conflict='tenant_id').execute()
    created = sb.table('tenant_settings').select('*').eq('tenant_id', str(current_user.tenant_id)).maybe_single().execute()
    return created.data or {}


@router.patch('/tenant')
def update_tenant_settings(
    body: TenantSettingsPatch,
    current_user: CurrentUser = Depends(require_role('admin')),
):
    sb = _sb()
    patch = body.to_patch()
    if not patch:
        raise HTTPException(status_code=400, detail='Aucun champ modifiable')

    sb.table('tenant_settings').upsert({'tenant_id': str(current_user.tenant_id), **patch}, on_conflict='tenant_id').execute()
    updated = sb.table('tenant_settings').select('*').eq('tenant_id', str(current_user.tenant_id)).maybe_single().execute()
    return updated.data or {}


@router.get('/profile')
def get_profile(current_user: CurrentUser = Depends(get_current_user)):
    sb = _sb()

    user_res = sb.table('users').select('*').eq('id', str(current_user.id)).maybe_single().execute()
    settings_res = sb.table('user_settings').select('*').eq('user_id', str(current_user.id)).maybe_single().execute()

    return {
        'user': user_res.data if user_res.data else {},
        'settings': settings_res.data if settings_res.data else {},
    }


@router.patch('/profile')
def update_profile(
    body: ProfilePatch,
    current_user: CurrentUser = Depends(get_current_user),
):
    sb = _sb()
    patch = body.to_patch()
    if not patch:
        raise HTTPException(status_code=400, detail='Aucun champ modifiable')

    res = sb.table('users').update(patch).eq('id', str(current_user.id)).execute()
    return res.data[0] if res.data else {}
