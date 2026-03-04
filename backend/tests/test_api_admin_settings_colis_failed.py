from types import SimpleNamespace
from uuid import uuid4
import unittest
from unittest.mock import patch

from fastapi import HTTPException

from app.api import admin as admin_api
from app.api import colis as colis_api
from app.api import settings as settings_api
from app.middleware.auth import CurrentUser
from app.schemas.admin import CreateLivreurRequest
from app.schemas.settings import TenantSettingsPatch


class FakeResult:
    def __init__(self, data=None, count=None):
        self.data = data
        self.count = count


class FakeTable:
    def __init__(self, execute_results=None):
        self.execute_results = list(execute_results or [FakeResult(data=[])])
        self.insert_payloads = []
        self.update_payloads = []
        self.upsert_payloads = []

    def select(self, *args, **kwargs):
        return self

    def eq(self, *args, **kwargs):
        return self

    def in_(self, *args, **kwargs):
        return self

    def order(self, *args, **kwargs):
        return self

    def limit(self, *args, **kwargs):
        return self

    def maybe_single(self):
        return self

    def insert(self, payload):
        self.insert_payloads.append(payload)
        return self

    def update(self, payload):
        self.update_payloads.append(payload)
        return self

    def upsert(self, payload, on_conflict=None):
        self.upsert_payloads.append((payload, on_conflict))
        return self

    def execute(self):
        if self.execute_results:
            return self.execute_results.pop(0)
        return FakeResult(data=[])


class FakeSupabase:
    def __init__(self, tables):
        self.tables = tables
        self.created_users = []

        class _AdminAuth:
            def __init__(self, outer):
                self.outer = outer

            def create_user(self, payload):
                self.outer.created_users.append(payload)
                return SimpleNamespace(user=SimpleNamespace(id=uuid4()))

        self.auth = SimpleNamespace(admin=_AdminAuth(self))

    def table(self, name):
        return self.tables[name]


def make_user(role='admin'):
    return CurrentUser(
        id=uuid4(),
        tenant_id=uuid4(),
        email='admin@test.com',
        role=role,
        nom='Admin',
    )


class TestAdminSettingsColisFailedAPI(unittest.TestCase):
    def test_admin_create_livreur_uses_schema_and_creates_auth_user(self):
        users_table = FakeTable([FakeResult(data=[{'id': str(uuid4())}])])
        sb = FakeSupabase({'users': users_table})

        with patch.object(admin_api, 'get_supabase_admin', return_value=sb):
            current_user = make_user()
            req = CreateLivreurRequest(nom='Jean Dupont', email='jean@test.com', password='password123')
            out = admin_api.create_livreur(req, current_user)

        self.assertEqual(out['role'], 'livreur')
        self.assertEqual(sb.created_users[0]['app_metadata']['tenant_id'], str(current_user.tenant_id))
        self.assertEqual(users_table.insert_payloads[0]['email'], 'jean@test.com')

    def test_settings_update_tenant_rejects_empty_patch(self):
        sb = FakeSupabase({'tenant_settings': FakeTable()})
        with patch.object(settings_api, 'get_supabase_admin', return_value=sb):
            with self.assertRaises(HTTPException) as ctx:
                settings_api.update_tenant_settings(TenantSettingsPatch(), make_user())

        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn('Aucun champ modifiable', str(ctx.exception.detail))

    def test_settings_update_tenant_upserts_and_returns_updated(self):
        tenant_table = FakeTable([
            FakeResult(data=[{'tenant_id': 'x'}]),
            FakeResult(data={'tenant_id': 'x', 'auto_optimize': True, 'max_colis_per_tournee': 80}),
        ])
        sb = FakeSupabase({'tenant_settings': tenant_table})

        with patch.object(settings_api, 'get_supabase_admin', return_value=sb):
            out = settings_api.update_tenant_settings(
                TenantSettingsPatch(auto_optimize=True, max_colis_per_tournee=80),
                make_user(),
            )

        payload, conflict = tenant_table.upsert_payloads[0]
        self.assertTrue(payload['auto_optimize'])
        self.assertEqual(payload['max_colis_per_tournee'], 80)
        self.assertEqual(conflict, 'tenant_id')
        self.assertTrue(out['auto_optimize'])

    def test_colis_mark_failed_inserts_history_and_updates_colis(self):
        colis_table = FakeTable([
            FakeResult(data={'id': 'c1', 'statut': 'pending', 'failure_attempts': 2}),
            FakeResult(data=[{'ok': True}]),
        ])
        tournee_colis = FakeTable([FakeResult(data={'tournee_id': 't1'})])
        delivery_failures = FakeTable([FakeResult(data=[{'id': 'f1'}])])

        sb = FakeSupabase(
            {
                'colis': colis_table,
                'tournee_colis': tournee_colis,
                'delivery_failures': delivery_failures,
            }
        )

        with patch.object(colis_api, 'get_supabase_admin', return_value=sb):
            out = colis_api.mark_failed('c1', {'reason': 'absent', 'details': 'no answer'}, make_user('livreur'))

        self.assertEqual(out['status'], 'failed')
        self.assertEqual(out['attempts'], 3)
        self.assertEqual(delivery_failures.insert_payloads[0]['tournee_id'], 't1')
        update_payload = colis_table.update_payloads[-1]
        self.assertEqual(update_payload['statut'], 'failed')
        self.assertEqual(update_payload['failure_attempts'], 3)
        self.assertIsInstance(update_payload['last_failed_at'], str)

    def test_colis_list_failed_returns_enriched_reason(self):
        colis_rows = [
            {
                'id': 'c1',
                'nom': 'Client 1',
                'adresse': 'Rue 1',
                'code_postal': '10000',
                'ville': 'Troyes',
                'telephone': '0102030405',
                'failure_attempts': 2,
                'last_failed_at': '2026-03-01T10:00:00+00:00',
            }
        ]
        failures_rows = [
            {
                'colis_id': 'c1',
                'reason': 'wrong_address',
                'details': 'bad number',
                'photo_url': None,
                'created_at': '2026-03-01T10:00:00+00:00',
            },
            {
                'colis_id': 'c1',
                'reason': 'absent',
                'details': 'old',
                'photo_url': None,
                'created_at': '2026-02-20T10:00:00+00:00',
            },
        ]

        sb = FakeSupabase(
            {
                'colis': FakeTable([FakeResult(data=colis_rows)]),
                'delivery_failures': FakeTable([FakeResult(data=failures_rows)]),
            }
        )

        with patch.object(colis_api, 'get_supabase_admin', return_value=sb):
            out = colis_api.list_failed(make_user())

        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]['id'], 'c1')
        self.assertEqual(out[0]['reason'], 'wrong_address')
        self.assertEqual(out[0]['details'], 'bad number')


if __name__ == '__main__':
    unittest.main()
