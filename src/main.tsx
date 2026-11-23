

import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./design-system/tokens.css";
import "./design-system/typography.css";
import "./design-system/accessibility.css";
import "./design-system/components.css";
import "./design-system/layout.css";
import "./styles.css";
import AdminApp from "./admin/AdminApp";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {window.location.pathname.startsWith("/admin") ? (
      <AdminApp />
    ) : (
      <App />
    )}
  </React.StrictMode>,
);