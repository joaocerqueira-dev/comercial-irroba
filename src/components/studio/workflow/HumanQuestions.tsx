import { Field } from "@/components/ui/Field";

export interface HumanAnswers {
  sentirEm5s: string;
  problemaReal: string;
  lojasAdmiradas: string;
}

const QUESTIONS: Array<{ key: keyof HumanAnswers; label: string; hint: string }> = [
  { key: "sentirEm5s", label: "O que a cliente precisa sentir ou entender em 5 segundos?", hint: "Ex.: que é couro de verdade, feito à mão" },
  { key: "problemaReal", label: "Qual é o problema real da loja?", hint: "Ex.: a cliente erra o número e pergunta tudo no WhatsApp" },
  {
    key: "lojasAdmiradas",
    label: "Lojas que o cliente admira (opcional)",
    hint: "Cole os links. Sem links, buscamos lojas parecidas com a dele",
  },
];

/** O que só quem gera a proposta sabe. O resto a IA coleta na loja. */
export function HumanQuestions({
  value,
  onChange,
  disabled,
  inputClassName,
  labelClassName,
}: {
  value: HumanAnswers;
  onChange: (next: HumanAnswers) => void;
  disabled?: boolean;
  inputClassName: string;
  labelClassName: string;
}) {
  return QUESTIONS.map((q) => (
    <Field key={q.key} className="" label={q.label} labelClassName={labelClassName}>
      <textarea
        rows={2}
        maxLength={2000}
        disabled={disabled}
        className={inputClassName}
        placeholder={q.hint}
        value={value[q.key]}
        onChange={(e) => onChange({ ...value, [q.key]: e.target.value })}
      />
    </Field>
  ));
}
