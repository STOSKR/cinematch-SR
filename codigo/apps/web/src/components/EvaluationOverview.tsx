"use client";

import { useEffect, useMemo, useState } from "react";
import { demoEvaluation } from "@/lib/demo-data";

type EvaluationRow = (typeof demoEvaluation)[number];

const metricLabels = {
  precision: "Precisión",
  recall: "Recall",
  f1: "F1",
  mae: "MAE",
} as const;

export function EvaluationOverview() {
  const [rows, setRows] = useState<EvaluationRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    fetch("/api/evaluation")
      .then((response) => {
        if (!response.ok) {
          throw new Error("No se pudo cargar la evaluación.");
        }

        return response.json();
      })
      .then((payload: { rows: EvaluationRow[] }) => {
        if (!active) return;
        setRows(payload.rows);
      })
      .catch(() => {
        if (!active) return;
        setRows(demoEvaluation);
        setError("Mostrando valores demo mientras se conecta la evaluación real.");
      });

    return () => {
      active = false;
    };
  }, []);

  const bestF1 = useMemo(() => {
    if (!rows?.length) return null;
    return rows.reduce((best, row) => (row.f1 > best.f1 ? row : best), rows[0]);
  }, [rows]);

  if (!rows) {
    return (
      <section className="panel section">
        <h2>Comparativa de modos</h2>
        <p className="muted">Cargando métricas...</p>
        <div className="evaluation-skeleton grid-3 section" aria-busy="true">
          {Array.from({ length: 3 }).map((_, index) => (
            <article className="card skeleton-card" key={index}>
              <div className="skeleton-line title" />
              <div className="skeleton-line metric" />
              <div className="skeleton-chips">
                <span className="skeleton-chip" />
                <span className="skeleton-chip" />
                <span className="skeleton-chip" />
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="panel section">
      <div className="evaluation-head">
        <div>
          <p className="eyebrow">Comparativa interna</p>
          <h2>Qué modo está funcionando mejor</h2>
        </div>
        {bestF1 ? (
          <p className="winner-pill">
            Mejor equilibrio: <strong>{bestF1.technique}</strong>
          </p>
        ) : null}
      </div>

      {error ? <p className="status error">{error}</p> : null}

      <div className="metric-board">
        {rows.map((row) => (
          <article className="metric-card" key={row.technique}>
            <div className="metric-card-head">
              <h3>{row.technique}</h3>
              <strong>{row.f1.toFixed(2)}</strong>
            </div>
            <span className="muted">F1 score</span>
            <div className="score-bars" aria-label={`Métricas de ${row.technique}`}>
              {(["precision", "recall", "f1"] as const).map((metric) => (
                <div className="bar-row" key={metric}>
                  <span>{metricLabels[metric]}</span>
                  <span className="bar-track">
                    <span className="bar-fill" style={{ width: `${row[metric] * 100}%` }} />
                  </span>
                  <strong>{row[metric].toFixed(2)}</strong>
                </div>
              ))}
              <div className="bar-row">
                <span>{metricLabels.mae}</span>
                <span className="bar-track lower-is-better">
                  <span className="bar-fill" style={{ width: `${Math.max(0, 1 - row.mae) * 100}%` }} />
                </span>
                <strong>{row.mae.toFixed(2)}</strong>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
