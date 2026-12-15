import { useEffect, useState } from "react";
import { Bot } from "lucide-react";
import api from "../api";
import CareerUniverse from "../components/CareerUniverse";

export default function Careers() {
  const [recommendations, setRecommendations] = useState([]);
  const [agentAdvice, setAgentAdvice] = useState(null);
  const [graph, setGraph] = useState({ nodes: [], edges: [] });
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchCareers = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError("");
    try {
      const [recRes, graphRes, oppRes] = await Promise.allSettled([
        api.get("/career-recommendations"),
        api.get("/api/skillbridge/graph"),
        api.get("/opportunities"),
      ]);

      if (recRes.status === "fulfilled") {
        setRecommendations(recRes.value.data?.recommendations || []);
        setAgentAdvice(recRes.value.data?.agent_advice || null);
      } else {
        throw recRes.reason;
      }

      if (graphRes.status === "fulfilled") {
        setGraph({
          nodes: graphRes.value.data?.nodes || [],
          edges: graphRes.value.data?.edges || [],
        });
      }

      if (oppRes.status === "fulfilled") {
        setOpportunities(oppRes.value.data || []);
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load career recommendations. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      await fetchCareers(false);
    })();
  }, []);

  if (loading) {
    return <div className="cp-card">Loading Career Universe...</div>;
  }

  if (error) {
    return (
      <div className="cp-card">
        <p>{error}</p>
        <button type="button" className="cp-btn cp-btn-primary" onClick={fetchCareers}>
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <CareerUniverse
        recommendations={recommendations}
        graphNodes={graph.nodes}
        graphEdges={graph.edges}
        opportunities={opportunities}
      />

      {agentAdvice && (
        <section className="cp-card cp-card-accent">
          <h3 style={{ margin: "0 0 8px", display: "flex", alignItems: "center", gap: "8px" }}>
            <Bot size={18} color="var(--cp-cyan)" /> Career Agent Advice
          </h3>
          <p style={{ margin: 0, color: "var(--cp-text-secondary)", lineHeight: 1.6 }}>
            {typeof agentAdvice === "string"
              ? agentAdvice
              : agentAdvice.message || agentAdvice.advice || ""}
          </p>

          {Array.isArray(agentAdvice.suggestions) && agentAdvice.suggestions.length > 0 && (
            <ul style={{ marginTop: "10px", paddingLeft: "20px", color: "var(--cp-text)" }}>
              {agentAdvice.suggestions.map((suggestion, index) => (
                <li key={index} style={{ marginBottom: "4px" }}>{suggestion}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
