import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <p className="font-heading text-display font-bold">404</p>
        <h1 className="mt-2 font-heading text-h2 font-bold">We could not find this page</h1>
        <Link href="/home" className="mt-6 inline-flex min-h-12 items-center rounded-[12px] bg-primary px-5 font-semibold text-on-primary">
          Go to Home
        </Link>
      </div>
    </main>
  );
}
