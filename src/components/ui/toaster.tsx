"use client"

import { CircleCheck, CircleAlert, Info, TriangleAlert } from "lucide-react";
import { useToast } from "@/hooks/use-toast"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"

export function Toaster() {
  const { toasts } = useToast()

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        const Icon = props.variant === "success" ? CircleCheck : props.variant === "destructive" ? CircleAlert : props.variant === "warning" ? TriangleAlert : Info;
        return (
          <Toast key={id} {...props} className="study-toast">
            <Icon className="toast-symbol" size={22} aria-hidden="true" />
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose aria-label="Dismiss notification" />
          </Toast>
        )
      })}
      <ToastViewport className="study-toast-viewport" />
    </ToastProvider>
  )
}
