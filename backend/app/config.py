from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    openai_api_key: str = ""
    openai_model: str = "gpt-4.1-mini"
    database_sqlite_path: str = "./metadata.db"
    database_duckdb_path: str = "./data.duckdb"
    upload_dir: str = "/tmp/apicem_uploads"
    max_upload_mb: int = 50
    llm_timeout_seconds: int = 15

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


settings = Settings()
