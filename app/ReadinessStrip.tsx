import { decisionTopics } from "../lib/readiness";
import styles from "./DecisionDashboard.module.css";

export default function ReadinessStrip({
  focus,
}: {
  focus: "network" | "software" | "journeys" | "adoption";
}) {
  const text = decisionTopics()[focus].detail;
  return (
    <p className={styles.strip}>
      {text} <a href={"/#" + focus}>Open the decision dashboard</a>
    </p>
  );
}
