import { useResetDemo } from "@/components/ward-management/demo-reset/ward-reset-demo";

/** The account menu's Reset demo on its own (D-693), for tests about what a reset does. */
export function ResetDemoButton() {
  const { offered, ask, confirm } = useResetDemo();
  return (
    <>
      {offered ? (
        <button type="button" data-testid="reset-demo" onClick={ask}>
          Reset demo
        </button>
      ) : null}
      {confirm}
    </>
  );
}
