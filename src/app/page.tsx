import { Disc3, ShieldCheck } from "lucide-react";
import { PlaylistWizard } from "@/components/PlaylistWizard";
import { getAllProvidersStatus } from "@/lib/providers";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialProviders = await getAllProvidersStatus();

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(139,92,246,0.14),_transparent_55%)]">
      <header className="border-b border-zinc-900/90 bg-zinc-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-lg shadow-violet-500/20">
              <Disc3 className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-zinc-100">
                Playlistwins
              </span>
              <span className="ml-2 rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-400">
                MVP
              </span>
            </div>
          </div>

          <div className="hidden items-center gap-1.5 text-xs text-zinc-400 sm:flex">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Sessão stateless criptografada • Sem cadastro
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 space-y-8">
        <div className="space-y-3 text-center sm:text-left">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-100 sm:text-4xl">
            Leve suas playlists para outro streaming sem dor de cabeça
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
            Transfira playlists entre{" "}
            <span className="text-emerald-400 font-medium">Spotify</span>,{" "}
            <span className="text-rose-400 font-medium">YouTube Music</span> e{" "}
            <span className="text-violet-400 font-medium">Deezer</span> usando
            matching inteligente por ISRC e revisão faixa a faixa antes de
            criar.
          </p>
        </div>

        <PlaylistWizard initialProviders={initialProviders} />
      </main>
    </div>
  );
}
