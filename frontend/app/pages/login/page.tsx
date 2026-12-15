import Button from "@/components/Button";

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-[#08080D] px-6 py-10 text-white">
      <section className="mx-auto flex max-w-md flex-col gap-8">
        <div>
          <p className="text-sm font-medium text-[#FF3B6B]">ShareFlix</p>
          <h1 className="mt-4 text-3xl font-bold">Connexion</h1>
          <p className="mt-2 text-sm text-[#A1A1AA]">
            Retrouve tes films, tes séries et tes listes partagées.
          </p>
        </div>

        <form className="flex flex-col gap-4">
          <input
            className="h-13 rounded-2xl border border-[#2A2A36] bg-[#1E1E28] px-4 text-white placeholder:text-[#A1A1AA]"
            placeholder="Adresse e-mail"
            type="email"
          />

          <input
            className="h-13 rounded-2xl border border-[#2A2A36] bg-[#1E1E28] px-4 text-white placeholder:text-[#A1A1AA]"
            placeholder="Mot de passe"
            type="password"
          />

          <Button type="submit">Se connecter</Button>
        </form>
      </section>
    </main>
  );
}