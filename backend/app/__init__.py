import logging

from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException

from .config import Config
from .models import db


def create_app(overrides=None):
    app = Flask(__name__, instance_relative_config=False)
    app.config.from_object(Config)
    if overrides:
        app.config.update(overrides)
    logging.basicConfig(level=logging.INFO)

    app.config["UPLOAD_DIR"].mkdir(parents=True, exist_ok=True)
    db_uri = app.config["SQLALCHEMY_DATABASE_URI"]
    if db_uri.startswith("sqlite:///"):
        from pathlib import Path
        Path(db_uri.replace("sqlite:///", "")).parent.mkdir(parents=True, exist_ok=True)

    db.init_app(app)

    from .routes import auth, content, foods, medicines
    for bp in (auth.bp, foods.bp, medicines.bp, content.bp):
        app.register_blueprint(bp, url_prefix="/api")

    @app.errorhandler(HTTPException)
    def http_error(e):
        return jsonify(error=e.name.lower().replace(" ", "_"), message=e.description), e.code

    with app.app_context():
        db.create_all()
        _add_missing_columns()
        if app.config.get("SEED_DEMO"):
            from .seed import seed_demo
            seed_demo()

    return app


def _add_missing_columns():
    """Tiny migration step: add columns introduced after a database was first created."""
    from sqlalchemy import inspect, text

    wanted = {"scan": {"items": "JSON", "note": "VARCHAR(200)"}, "medicine": {"info": "JSON"}}
    insp = inspect(db.engine)
    for table, cols in wanted.items():
        if not insp.has_table(table):
            continue
        have = {c["name"] for c in insp.get_columns(table)}
        for col, kind in cols.items():
            if col not in have:
                with db.engine.begin() as conn:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {kind}"))
