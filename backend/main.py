import os
import sqlite3
from contextlib import closing
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from solver import solve

W = 300
DB = os.environ.get("DB_PATH", "commandes.db")

app = FastAPI(title="MyTissue - Optimisation de découpe")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def db():
    db_path = Path(DB)
    if db_path.parent != Path("."):
        db_path.parent.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(DB)
    c.execute(
        "CREATE TABLE IF NOT EXISTS commande("
        "id INTEGER PRIMARY KEY, client TEXT, largeur INT, quantite INT)"
    )
    return c


class Ligne(BaseModel):
    largeur: int = Field(gt=0, le=W)
    quantite: int = Field(gt=0, le=100000)


class Client(BaseModel):
    nom: str = Field(min_length=1)
    lignes: list[Ligne] = Field(min_length=1)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/clients", status_code=201)
def ajouter(client: Client):
    with closing(db()) as c, c:
        c.executemany(
            "INSERT INTO commande(client,largeur,quantite) VALUES(?,?,?)",
            [(client.nom, l.largeur, l.quantite) for l in client.lignes],
        )
    return {"ok": True}


@app.get("/commandes")
def lister():
    with closing(db()) as c:
        rows = c.execute(
            "SELECT id,client,largeur,quantite FROM commande"
        ).fetchall()
    return [dict(zip(("id", "client", "largeur", "quantite"), r)) for r in rows]


@app.delete("/commandes/{id}", status_code=204)
def supprimer(id: int):
    with closing(db()) as c, c:
        c.execute("DELETE FROM commande WHERE id=?", (id,))


@app.post("/optimiser")
def optimiser():
    with closing(db()) as c:
        orders = c.execute("SELECT largeur,quantite FROM commande").fetchall()
    if not orders:
        raise HTTPException(400, "Aucune commande")
    return solve(orders, W)
