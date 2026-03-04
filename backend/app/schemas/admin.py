from pydantic import BaseModel, Field, field_validator


class CreateLivreurRequest(BaseModel):
    nom: str = Field(min_length=1, max_length=120)
    email: str
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        value = value.strip()
        if "@" not in value or "." not in value.split("@")[-1]:
            raise ValueError("email invalide")
        return value
