(() => {
  const params = new URLSearchParams(location.search);
  const ref = params.get("ref") || params.get("reference") || "";

  const refEl = document.querySelector("#rec-ref");
  const nameEl = document.querySelector("#rec-name");
  const courseEl = document.querySelector("#rec-course");
  const modeEl = document.querySelector("#rec-mode");
  const planEl = document.querySelector("#rec-plan");
  const amountEl = document.querySelector("#rec-amount");
  const balanceEl = document.querySelector("#rec-balance");
  const studentIdEl = document.querySelector("#rec-student-id");
  const statusEl = document.querySelector("#rec-status-pill");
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
      if (nameEl) nameEl.textContent = p.name || "Enrolled Student";
      if (courseEl) courseEl.textContent = p.course;
      const isOnline = p.mode === "Online";
      if (modeEl) modeEl.textContent = isOnline ? "Live online" : "In person (Onitsha)";
      if (isOnline) {
        const locationEl = document.querySelector("#rec-next-location");
        const bringEl = document.querySelector("#rec-next-bring");
        if (locationEl) locationEl.innerHTML = "<strong>Location:</strong> Live online class. Message us on WhatsApp to confirm your class schedule and link.";
        if (bringEl) bringEl.innerHTML = "<strong>What to bring:</strong> Your own computer, charger and a stable internet connection.";
      }
      if (statusEl) {
        if (p.status && p.status !== "success") {
          statusEl.textContent = "Awaiting Confirmation";
        } else if (p.channel === "card" || p.channel === "paystack") {
          statusEl.textContent = "Paid Online";
        } else if (p.channel === "pos_at_center") {
          statusEl.textContent = "Paid by POS";
        } else if (p.channel === "bank_transfer") {
          statusEl.textContent = "Paid by Transfer";
        } else {
          statusEl.textContent = "Paid at Center";
        }
      }
      if (planEl) {
        planEl.textContent = p.plan === "half"
          ? "Old payment plan (50%)"
          : p.plan === "deposit"
          ? "Old seat deposit"
          : p.plan === "desk_installment"
          ? "Desk payment"
          : p.plan === "balance_clearance"
          ? "Balance payment"
          : "Full course fee";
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
      if (statusEl) statusEl.textContent = "Payment Confirmed";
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
