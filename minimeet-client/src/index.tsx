import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ToastProvider, ToastContainer } from "./components/ToastSystem";
import "./index.css";

const root = ReactDOM.createRoot(
  document.getElementById("root") as HTMLElement,
);
root.render(
  <React.StrictMode>
    <ToastProvider>
      <App />
      <ToastContainer />
    </ToastProvider>
  </React.StrictMode>,
);
