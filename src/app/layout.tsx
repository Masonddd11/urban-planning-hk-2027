import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import "cesium/Build/Cesium/Widgets/widgets.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hong Kong 3D Planning Advisor",
  description:
    "A 3D OZP land-use explorer and spatially grounded AI planning advisor for Hong Kong's Northern Metropolis.",
  icons: {
    icon: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#05070b",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
