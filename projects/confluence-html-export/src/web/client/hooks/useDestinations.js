import { useState, useEffect } from "react";
import { api } from "../api.js";

export function useDestinations(ready) {
  const [destinations, setDestinations] = useState(null);
  const [destinationError, setDestinationError] = useState("");
  const [loading, setLoading] = useState(false);
  async function loadDestinations() {
    setLoading(true);
    setDestinationError("");
    try {
      setDestinations(await api("/destinations"));
    } catch (error) {
      setDestinationError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (ready && !destinations) loadDestinations();
  }, [ready]);
  return { destinations, destinationError, loading, loadDestinations };
}
