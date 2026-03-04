from pydantic import BaseModel, Field, field_validator


class UserSettingsPatch(BaseModel):
    language: str | None = Field(default=None, max_length=10)
    theme: str | None = Field(default=None, pattern="^(light|dark|auto)$")
    notification_push: bool | None = None
    notification_email: bool | None = None
    notification_sms: bool | None = None
    auto_sync_wifi_only: bool | None = None

    def to_patch(self) -> dict:
        return self.model_dump(exclude_none=True)


class TenantSettingsPatch(BaseModel):
    notification_enabled: bool | None = None
    notification_low_stock: bool | None = None
    notification_failed_delivery: bool | None = None
    auto_optimize: bool | None = None
    max_colis_per_tournee: int | None = Field(default=None, ge=1, le=10000)
    default_time_window_start: str | None = None
    default_time_window_end: str | None = None

    @field_validator("default_time_window_start", "default_time_window_end")
    @classmethod
    def validate_hhmm(cls, value: str | None) -> str | None:
        if value is None:
            return value
        if len(value) != 5 or value[2] != ":":
            raise ValueError("must be HH:MM")
        hh, mm = value.split(":")
        if not hh.isdigit() or not mm.isdigit():
            raise ValueError("must be HH:MM")
        h, m = int(hh), int(mm)
        if h < 0 or h > 23 or m < 0 or m > 59:
            raise ValueError("must be HH:MM")
        return value

    def to_patch(self) -> dict:
        return self.model_dump(exclude_none=True)


class ProfilePatch(BaseModel):
    nom: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=20)

    def to_patch(self) -> dict:
        return self.model_dump(exclude_none=True)
