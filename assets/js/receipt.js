(() => {
  const params = new URLSearchParams(location.search);
  const ref = params.get("ref") || params.get("reference") || "";

  const refEl = document.querySelector("#rec-ref");
  const nameEl = document.querySelector("#rec-name");
  const courseEl = document.querySelector("#rec-course");
  const planEl = document.querySelector("#rec-plan");
  const amountEl = document.querySelector("#rec-amount");
  const balanceEl = document.querySelector("#rec-balance");
  const studentIdEl = document.querySelector("#rec-student-id");
  const waBtn = document.querySelector("#wa-confirm-btn");
  const printBtn = document.querySelector("#print-receipt-btn");

  if (printBtn) {
    printBtn.addEventListener("click", () => window.print());
  }

  if (!ref) {
    if (refEl) refEl.textContent = "No reference provided";
    return;
  }

  if (refEl) refEl.textContent = ref;

  async function loadReceipt() {
    try {
      const res = await fetch(`/api/pay/receipt?ref=${encodeURIComponent(ref)}`);
      if (!res.ok) throw new Error("Receipt fetch failed");
      const data = await res.json();
      if (!data.ok || !data.payment) throw new Error("Invalid receipt");

      const p = data.payment;
      if (nameEl) nameEl.textContent = p.name;
      if (courseEl) courseEl.textContent = p.course;
      if (planEl) {
        planEl.textContent = p.plan === "half"
          ? "50% 1st Installment"
          : p.plan === "deposit"
          ? "Seat Reservation Deposit"
          : "Full Tuition Fee";
      }
      if (amountEl) amountEl.textContent = `₦${Number(p.amount_paid).toLocaleString()}`;
      if (balanceEl) {
        const bal = Number(p.balance_due);
        balanceEl.textContent = bal > 0 ? `₦${bal.toLocaleString()}` : "₦0.00 (Fully Paid)";
      }
      if (studentIdEl) {
        studentIdEl.textContent = data.student_id || "Provisioned (Check WhatsApp/Portal)";
      }

      if (waBtn) {
        const text = `Hello OCATECH, I just paid ₦${Number(p.amount_paid).toLocaleString()} for ${p.course} online via Paystack. My payment reference is ${p.reference}.`;
        waBtn.href = `https://wa.me/2348165321429?text=${encodeURIComponent(text)}`;
        waBtn.target = "_blank";
        waBtn.rel = "noopener noreferrer";
      }
    } catch {
      // Fallback: If D1 look-up is slow or unavailable, keep reference displayed
      if (nameEl) nameEl.textContent = "Enrolled Student";
      if (courseEl) courseEl.textContent = "Confirmed Course Enrolment";
      if (planEl) planEl.textContent = "Paystack Online Payment";
      if (amountEl) amountEl.textContent = "Verified";
      if (balanceEl) balanceEl.textContent = "See Center Desk";
      if (waBtn) {
        const fallbackText = `Hello OCATECH, I just paid for my course online via Paystack. My reference is ${ref}.`;
        waBtn.href = `https://wa.me/2348165321429?text=${encodeURIComponent(fallbackText)}`;
        waBtn.target = "_blank";
        waBtn.rel = "noopener noreferrer";
      }
    }
  }

  loadReceipt();
})();
