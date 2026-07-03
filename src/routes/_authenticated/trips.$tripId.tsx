import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/trips/$tripId")({
  component: () => <Outlet />,
});
