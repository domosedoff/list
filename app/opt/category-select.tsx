"use client";

export default function CategorySelect({ family, families }: { family: string; families: string[] }) {
  return <select name="family" defaultValue={family} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
    <option value="">Все категории</option>
    {families.map((name) => <option key={name}>{name}</option>)}
  </select>;
}
