import { createContext, useContext, useEffect, useState } from "react";
import { fetchTemples } from "./api";

const TemplesContext = createContext({
  temples: [],
  loading: true,
  error: null,
  refetch: () => {},
});

// Wraps the whole app (see App() in App.jsx) so every page reads the same
// temples list instead of each page fetching its own copy.
export function TemplesProvider({ children }) {
  const [temples, setTemples] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = () => {
    setLoading(true);
    fetchTemples()
      .then((data) => {
        setTemples(data);
        setError(null);
      })
      .catch((err) => setError(err.message || "Failed to load temples"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <TemplesContext.Provider value={{ temples, loading, error, refetch: load }}>
      {children}
    </TemplesContext.Provider>
  );
}

export function useTemples() {
  return useContext(TemplesContext);
}
