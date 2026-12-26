import numpy as np
from scipy.optimize import linprog, milp, LinearConstraint, Bounds


def patterns(widths, W):
    """Tous les schémas de coupe maximaux (plus aucune pièce ne rentre)."""
    out = []

    def rec(i, rest, cur):
        if i == len(widths):
            if rest < min(widths):
                out.append(cur)
            return
        for k in range(rest // widths[i], -1, -1):
            rec(i + 1, rest - k * widths[i], cur + [k])

    rec(0, W, [])
    return out


def solve(orders, W=300):
    """orders : liste de (largeur_cm, quantité)."""
    demand = {}
    for w, q in orders:
        demand[w] = demand.get(w, 0) + q
    widths = sorted(demand, reverse=True)
    d = np.array([demand[w] for w in widths])
    P = patterns(widths, W)
    A = np.array(P).T
    c = np.ones(len(P))
    lp = linprog(c, A_ub=-A, b_ub=-d, method="highs-ds")  # simplexe dual
    ip = milp(
        c,
        constraints=LinearConstraint(A, lb=d),
        integrality=c,
        bounds=Bounds(0),
        options={"time_limit": 30},
    )
    if ip.x is None:
        raise RuntimeError(ip.message)
    x = np.rint(ip.x).astype(int)
    plan = [
        {
            "coupes": {w: k for w, k in zip(widths, p) if k},
            "rouleaux": int(n),
            "chute_cm": W - sum(w * k for w, k in zip(widths, p)),
        }
        for p, n in zip(P, x)
        if n
    ]
    total = int(x.sum())
    return {
        "rouleaux": total,
        "borne_lp": round(float(lp.fun), 3),
        "optimal_prouve": ip.status == 0,
        "perte_totale_cm": total * W - int(np.dot(widths, d)),
        "surplus": {w: int(s) for w, s in zip(widths, A @ x - d)},
        "plan": plan,
    }
