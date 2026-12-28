import { Bell } from "lucide-react";
import { ArenaAlertForm } from "@/components/arena/ArenaAlertForm";

export function ArenaAlertSignup({ source = "arena" }: { source?: string }) {
  return (
    <section id="alertes" className="relative my-12 overflow-hidden rounded-lg bg-[#17120b] p-6 sm:p-10 md:p-12">
      <div className="relative z-10 mx-auto max-w-4xl">
        <p className="flex items-center gap-2 text-sm font-bold text-amber-400">
          <Bell className="h-4 w-4" aria-hidden />
          Alertes Directes Arena Culture
        </p>

        <h2 className="mt-4 font-display text-2xl font-extrabold text-white sm:text-3xl md:text-4xl">
          Prochain invité, dans votre poche
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/70 sm:text-base">
          Laissez votre WhatsApp et/ou votre email. Dès qu’Arena Culture annonce un invité ou passe à la une, vous êtes prévenu instantanément.
        </p>

        <ArenaAlertForm source={source} />
      </div>
    </section>
  );
}
