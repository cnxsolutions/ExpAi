from uuid import UUID
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    user_id: UUID
    nom: Optional[str] = None


class UserCreate(BaseModel):
    email: str
    password: str
    nom: Optional[str] = None
    role: str = "livreur"  # admin | livreur


class UserResponse(BaseModel):
    id: UUID
    email: str
    nom: Optional[str]
    role: str
    tenant_id: UUID
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}
