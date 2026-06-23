import React from "react";
import { render, screen } from "@testing-library/react";
import App from "./App";

test("shows the lobby with a join control before entering a room", () => {
  render(<App />);
  expect(
    screen.getByRole("button", { name: /join room/i }),
  ).toBeInTheDocument();
  expect(screen.getByText(/MiniMeet/i)).toBeInTheDocument();
});
