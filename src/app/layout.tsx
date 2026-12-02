import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Playlistwins — Converta suas playlists entre streamings",
  description:
    "Transfira suas playlists entre Spotify, YouTube Music e Deezer em minutos, sem precisar criar conta.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark">
      <body className="font-sans antialiased min-h-screen bg-zinc-950 text-zinc-100">
        {children}
      </body>
    </html>
  );
}
