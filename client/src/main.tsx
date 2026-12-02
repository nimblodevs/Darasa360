import { createRoot } from "react-dom/client";
import { AppWrapper } from "./components/common/PageMeta.tsx";
import "./index.css";

const root = createRoot(document.getElementById("root")!);

void import("./App.tsx")
  .then(({ default: App }) => {
    root.render(
      <AppWrapper>
        <App />
      </AppWrapper>,
    );
  })
  .catch((error: unknown) => {
    root.render(
      <main role="alert" style={{ padding: "2rem", fontFamily: "sans-serif" }}>
        <h1>Unable to start client</h1>
        <p>{error instanceof Error ? error.message : "Unexpected startup error."}</p>
      </main>,
    );
  });