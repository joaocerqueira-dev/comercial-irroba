"use client";

import { AiImageSlot } from "../AiImageSlot";
import { HelpButton, HelpText, UndoButton, useFieldHelp, type FieldChromeProps } from "./FieldShell";

interface ImageFieldProps extends FieldChromeProps {
  previewId: string;
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  /** Permite limpar o campo (volta ao padrão). */
  allowClear?: boolean;
}

/** Imagem (envio do computador ou URL), com (i) e "desfazer". Usa o AiImageSlot sem IA. */
export function ImageField({ previewId, label, value, onChange, allowClear = true, help, onUndo }: ImageFieldProps) {
  const { helpId, helpOpen, toggleHelp } = useFieldHelp();
  return (
    <div className="space-y-1">
      <AiImageSlot
        previewId={previewId}
        label={label}
        value={value}
        onChange={onChange}
        allowAi={false}
        allowClear={allowClear}
        fit="contain"
        defaultAspectRatio="1:1"
        minRecommendedWidth={0}
        headerExtra={
          <>
            {help && <HelpButton label={label} open={helpOpen} controls={helpId} onToggle={toggleHelp} />}
            {onUndo && <UndoButton label={label} onUndo={onUndo} />}
          </>
        }
      />
      {help && (
        <HelpText id={helpId} open={helpOpen}>
          {help}
        </HelpText>
      )}
    </div>
  );
}
