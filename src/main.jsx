import "./storageShim.js";
import React from "react";
import ReactDOM from "react-dom/client";
import ButtonMaker from "./ButtonMaker.jsx";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ButtonMaker />
  </React.StrictMode>
);
