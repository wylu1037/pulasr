import { createRoot } from "react-dom/client";
import { LazyMotion, MotionConfig, domAnimation, useReducedMotion } from "motion/react";
import { App } from "./App";
import "./index.css";

function Root() {
  const reducedMotion = useReducedMotion();
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: reducedMotion ? 0 : 0.16, ease: "easeOut" }}>
        <App />
      </MotionConfig>
    </LazyMotion>
  );
}

createRoot(document.getElementById("root")!).render(<Root />);
