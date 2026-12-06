/** Mobile: fixed action bar above the bottom nav. Desktop: sits inline where it is placed. */
export function StickyBar({ children, desktopInline = true, tall }: { children: React.ReactNode; desktopInline?: boolean; tall?: boolean }) {
  return (
    <>
      <div aria-hidden className={tall ? "h-36 lg:hidden" : "h-24 lg:hidden"} />
      <div
        className={
          "fixed inset-x-0 bottom-[calc(80px+env(safe-area-inset-bottom))] z-30 border-t border-line bg-page/95 px-4 py-3 backdrop-blur " +
          (desktopInline ? "lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none" : "lg:hidden")
        }
      >
        <div className="mx-auto flex max-w-[720px] flex-col gap-2 lg:max-w-none">{children}</div>
      </div>
    </>
  );
}
