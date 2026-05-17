import type { AnchorHTMLAttributes, ReactNode } from "react";

type ButtonIntent = "primary" | "secondary";

export type ButtonProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  children: ReactNode;
  intent?: ButtonIntent;
};

const intentClass: Record<ButtonIntent, string> = {
  primary: "denta-button denta-button-primary",
  secondary: "denta-button denta-button-secondary"
};

export function Button({ children, className, intent = "primary", ...props }: ButtonProps) {
  const classes = [intentClass[intent], className].filter(Boolean).join(" ");
  return (
    <a className={classes} {...props}>
      {children}
    </a>
  );
}
