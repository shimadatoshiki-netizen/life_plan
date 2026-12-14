export function Brand() {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#f7f3ec]">
        <img src="/brand/logo-symbol.png" alt="" width="22" height="29" className="h-[29px] w-auto" />
      </span>
      <div>
        <h1 className="text-xl font-semibold leading-tight">Prismapage</h1>
        <p className="text-xs muted">自分の人生を、自分で設計する。</p>
      </div>
    </div>
  )
}
