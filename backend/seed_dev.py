import os
import uuid
import sys
from supabase import create_client
from dotenv import load_dotenv

# Set working directory to project root
load_dotenv()

URL = os.getenv("SUPABASE_URL")
KEY = os.getenv("SUPABASE_SERVICE_KEY")

if not URL or not KEY:
    print("Error: SUPABASE_URL and SUPABASE_SERVICE_KEY must be set in .env")
    sys.exit(1)

supabase = create_client(URL, KEY)

def seed():
    print("--- Seeding LivrAI Dev Environment ---")
    
    # 1. Create or Get Tenant
    tenant_slug = "dev-tenant"
    print(f"Checking for tenant: {tenant_slug}")
    try:
        res = supabase.table("tenants").select("*").eq("slug", tenant_slug).execute()
        if res.data:
            tenant = res.data[0]
            print(f"Tenant found: {tenant['id']}")
        else:
            print("Creating new tenant...")
            res = supabase.table("tenants").insert({
                "name": "Dev Delivery Corp",
                "slug": tenant_slug,
                "depot_lat": 48.8566,
                "depot_lng": 2.3522
            }).execute()
            tenant = res.data[0]
            print(f"Tenant created: {tenant['id']}")
    except Exception as e:
        print(f"Error handling tenant: {e}")
        return

    tenant_id = tenant['id']

    # 2. Create Admin User
    email = "admin@test.com"
    password = "password123"
    print(f"Ensuring user exists: {email}")
    
    user_id = None
    try:
        # Check if user exists in Auth
        users_resp = supabase.auth.admin.list_users()
        existing_user = next((u for u in users_resp.user if u.email == email), None) # Handle different SDK versions
        
        if not existing_user:
            print("Creating auth user...")
            auth_res = supabase.auth.admin.create_user({
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"role": "admin", "tenant_id": str(tenant_id)},
                "app_metadata": {"role": "admin", "tenant_id": str(tenant_id)}
            })
            user_id = auth_res.user.id
            print(f"Auth user created: {user_id}")
        else:
            user_id = existing_user.id
            print(f"Auth user already exists: {user_id}")
            
    except Exception as e:
        print(f"Error handling auth user: {e}")
        # Try a different way to access list_users if it failed
        try:
             # Fallback for older SDK
             if hasattr(users_resp, 'data'):
                 existing_user = next((u for u in users_resp.data if u.email == email), None)
                 if existing_user:
                     user_id = existing_user.id
        except:
             pass

    if not user_id:
        print("Failed to get/create user_id. Aborting.")
        return

    # 3. Mirror in 'users' table
    print("Mirroring user in 'users' table...")
    try:
        supabase.table("users").upsert({
            "id": user_id,
            "tenant_id": tenant_id,
            "email": email,
            "role": "admin",
            "nom": "Admin Test"
        }).execute()
        print("User mirrored successfully.")
    except Exception as e:
        print(f"Error mirroring user: {e}")

    print("\n--- Success! ---")
    print(f"Email: {email}")
    print(f"Password: {password}")
    print("You can now login to the mobile app with these credentials.")

if __name__ == "__main__":
    seed()
