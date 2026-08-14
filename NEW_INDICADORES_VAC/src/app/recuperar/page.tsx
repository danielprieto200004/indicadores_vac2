import { RecoverForm } from "@/components/shell/recover-form";
import { AuthLayout } from "@/components/shell/auth-layout";

export const metadata = { title: "Recuperar contraseña" };

export default function RecuperarPage() {
  return (
    <AuthLayout>
      <h2 className="mb-1 text-[22px] font-normal">Recuperar contraseña</h2>
      <p className="mb-5 text-[13px] text-tx-2">
        Te enviamos un código a tu correo institucional para que puedas fijar una nueva.
      </p>
      <RecoverForm />
    </AuthLayout>
  );
}
