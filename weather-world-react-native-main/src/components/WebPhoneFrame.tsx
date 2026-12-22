import React from "react";
import { Platform } from "react-native";

const isWideBrowser =
  Platform.OS === "web" &&
  typeof window !== "undefined" &&
  window.self === window.top &&
  window.innerWidth > 600;

/**
 * The layout is sized for phones. On a wide browser window the app is shown
 * inside a phone-sized frame, so it keeps its real proportions.
 */
const WebPhoneFrame: React.FC<{ children: React.ReactElement }> = ({
  children,
}) => {
  if (!isWideBrowser) {
    return children;
  }

  return (
    <div style={pageStyle}>
      <iframe title="Weather World" src={window.location.href} style={phoneStyle} />
    </div>
  );
};

const pageStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  height: "100vh",
  width: "100%",
  background: "#dfe7ef",
};

const phoneStyle: React.CSSProperties = {
  width: 390,
  height: "min(844px, calc(100vh - 48px))",
  border: "10px solid #14181f",
  borderRadius: 44,
  background: "#fff",
  boxShadow: "0 24px 60px rgba(20, 24, 31, 0.28)",
};

export default WebPhoneFrame;
