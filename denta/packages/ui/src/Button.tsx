import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

type ButtonIntent = "primary" | "secondary";
type ButtonSize = "sm" | "md";

type ButtonCommonProps = {
  children: ReactNode;
  className?: string;
  intent?: ButtonIntent;
  size?: ButtonSize;
};

type AnchorButtonProps = ButtonCommonProps &
  AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
  };

type NativeButtonProps = ButtonCommonProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    href?: never;
  };

export type ButtonProps = AnchorButtonProps | NativeButtonProps;

const intentClass: Record<ButtonIntent, string> = {
  primary: "denta-button denta-button-primary",
  secondary: "denta-button denta-button-secondary"
};

const sizeClass: Record<ButtonSize, string> = {
  md: "denta-button-md",
  sm: "denta-button-sm"
};

export function Button({ children, className, intent = "primary", size = "md", ...props }: ButtonProps) {
  const classes = [intentClass[intent], sizeClass[size], className].filter(Boolean).join(" ");
  if ("href" in props && props.href) {
    const anchorProps = props as AnchorButtonProps;
    return (
      <a className={classes} {...anchorProps}>
        {children}
      </a>
    );
  }
  const buttonProps = props as NativeButtonProps;
  return (
    <button {...buttonProps} className={classes} type={buttonProps.type ?? "button"}>
      {children}
    </button>
  );
}
