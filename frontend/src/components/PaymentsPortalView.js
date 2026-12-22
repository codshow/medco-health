import React, { useEffect, useState } from 'react';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  CreditCardIcon,
  DownloadIcon,
  LockIcon,
  MailIcon,
  ShieldIcon,
  SparklesIcon
} from './Icons';
import { OWNER_ADMIN_EMAIL } from './AdminPortalView';

const CLINICAL_CARE_PACKAGES = [
  {
    id: 'pkg-gp',
    title: 'Instant General Physician Teleconsult Credit',
    category: 'Consultation',
    price: 399,
    desc: 'Priority 1-on-1 video consult credit + PDF digital prescription.'
  },
  {
    id: 'pkg-watch',
    title: 'Smartwatch Telemetry Continuous Care Plan',
    category: 'Telemetry Plan',
    price: 499,
    desc: 'Annual BLE/Da Fit BP, HR & Lead II ECG alert escalation monitoring.'
  },
  {
    id: 'pkg-cardio',
    title: 'Cardiology Heart & BP Specialist Review',
    category: 'Cardiology',
    price: 699,
    desc: 'Senior Cardiologist review of 7-day wearable analytics & threshold tuning.'
  },
  {
    id: 'pkg-labs',
    title: 'Comprehensive CBC, Lipid & Glycemic Lab Panel',
    category: 'Diagnostics',
    price: 899,
    desc: 'Preventive blood workup synced cleanly into MedCo AI Report Analyzer.'
  }
];

const PROMO_CODES = {
  MEDCO20: { label: '20% Clinical Care Savings', type: 'percent', value: 20 },
  HEALTH50: { label: 'Flat ₹50 Wellness Credit', type: 'flat', value: 50 },
  FIRST100: { label: '₹100 First-Order Credit', type: 'flat', value: 100 }
};

function amountToWordsInr(num) {
  const n = Math.max(0, Math.round(Number(num) || 0));
  if (n === 0) return 'Zero Rupees Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const twoDigits = (x) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ''}`);
  const threeDigits = (x) => {
    const h = Math.floor(x / 100);
    const rem = x % 100;
    return `${h ? `${ones[h]} Hundred${rem ? ' ' : ''}` : ''}${rem ? twoDigits(rem) : ''}`;
  };
  let rem = n;
  const parts = [];
  if (rem >= 100000) {
    parts.push(`${twoDigits(Math.floor(rem / 100000))} Lakh`);
    rem %= 100000;
  }
  if (rem >= 1000) {
    parts.push(`${twoDigits(Math.floor(rem / 1000))} Thousand`);
    rem %= 1000;
  }
  if (rem > 0) parts.push(threeDigits(rem));
  return `Rupees ${parts.join(' ').trim()} Only`;
}

function printPaymentReceipt(rec) {
  const win = window.open('', '_blank', 'width=880,height=780');
  if (!win) return;
  const escape = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const pkgMatch = CLINICAL_CARE_PACKAGES.find((p) => String(rec.description || '').includes(p.title));
  const netAmount = Number(rec.amount) || 0;
  const baseAmount = Number(rec.baseAmount) || (pkgMatch ? pkgMatch.price : netAmount);
  const discountAmount = Number(rec.discountAmount) || Math.max(0, baseAmount - netAmount);
  const serviceScope = rec.serviceNotes || pkgMatch?.desc || 'Verified specialist consultation, clinical telemetry review, and signed digital Rx access.';
  const sacCode = rec.category === 'Diagnostics' ? '999316' : '999312';
  const durationLabel = rec.category === 'Telemetry Plan' ? '12 Months' : '1 Session / Order';
  const issueDate = new Date(rec.createdAt || Date.now());
  const formattedDate = issueDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const formattedTime = issueDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const sigPreview = escape(String(rec.signature || 'hmac_sha256_verified_sandbox'));

  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>MedCo Tax &amp; Clinical Invoice — ${escape(rec.invoiceNo)}</title>
        <style>
          @page { size: A4; margin: 12mm; }
          * { box-sizing: border-box; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #ffffff; }
          .sheet { max-width: 780px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; }
          .topbar { background: linear-gradient(135deg, #062825 0%, #0f766e 100%); color: #ffffff; padding: 22px 26px; display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
          .brand { font-size: 21px; font-weight: 800; letter-spacing: -0.02em; }
          .brand-sub { font-size: 11.5px; color: #ccfbf1; margin-top: 4px; line-height: 1.5; }
          .inv-meta { text-align: right; font-size: 12px; line-height: 1.65; }
          .paid-stamp { display: inline-block; background: #10b981; color: #062825; font-weight: 800; font-size: 11px; padding: 3px 10px; border-radius: 9999px; letter-spacing: 0.06em; text-transform: uppercase; margin-bottom: 6px; }
          .body { padding: 22px 26px; }
          .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 18px; }
          .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; font-size: 12px; line-height: 1.65; }
          .card-title { font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.07em; color: #0f766e; margin-bottom: 5px; }
          .txn-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
          .txn-box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 11px; background: #ffffff; }
          .txn-lbl { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; }
          .txn-val { font-size: 11.5px; font-weight: 700; color: #0f172a; margin-top: 3px; word-break: break-all; font-variant-numeric: tabular-nums; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
          th { background: #0f766e; color: #ffffff; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; padding: 10px 10px; text-align: left; }
          th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; }
          td { border-bottom: 1px solid #e2e8f0; padding: 11px 10px; font-size: 12.5px; vertical-align: top; }
          .item-title { font-weight: 700; color: #0f172a; }
          .item-desc { font-size: 11px; color: #475569; margin-top: 3px; line-height: 1.45; }
          .summary-wrap { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 16px; align-items: start; margin-bottom: 18px; }
          .mail-box { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 12px 14px; font-size: 11.5px; line-height: 1.6; color: #064e3b; }
          .totals { border: 1px solid #cbd5e1; border-radius: 10px; overflow: hidden; font-size: 12px; }
          .tot-row { display: flex; justify-content: space-between; padding: 7px 12px; border-bottom: 1px solid #e2e8f0; font-variant-numeric: tabular-nums; }
          .tot-grand { display: flex; justify-content: space-between; padding: 10px 12px; background: #0f172a; color: #ffffff; font-size: 14px; font-weight: 800; font-variant-numeric: tabular-nums; }
          .words { font-size: 11px; color: #334155; font-weight: 600; margin-top: 8px; }
          .sign-row { display: flex; justify-content: space-between; align-items: flex-end; gap: 18px; border-top: 1px dashed #cbd5e1; padding-top: 14px; font-size: 11px; color: #475569; }
          .sign-box { text-align: right; }
          .sign-title { font-size: 12px; font-weight: 800; color: #0f172a; }
          @media print { body { padding: 0; } .sheet { border: none; } }
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="topbar">
            <div>
              <div class="brand">MedCo Smart Healthcare &amp; Telemetry</div>
              <div class="brand-sub">
                Clinical Telehealth, BLE Watch Monitoring &amp; Digital Rx Platform<br />
                Haldia Health-Tech Campus, West Bengal 721657 • India<br />
                Clinical Reg: WB-MED-2026-8419 • SAC: ${escape(sacCode)} • GST: Exempt Clinical Care
              </div>
            </div>
            <div class="inv-meta">
              <div class="paid-stamp">PAID &amp; VERIFIED</div>
              <div style="font-size:15px;font-weight:800;">TAX &amp; CLINICAL INVOICE</div>
              <div><strong>Invoice No:</strong> ${escape(rec.invoiceNo)}</div>
              <div><strong>Issued:</strong> ${escape(formattedDate)} at ${escape(formattedTime)}</div>
              <div><strong>Currency:</strong> INR (₹)</div>
            </div>
          </div>

          <div class="body">
            <div class="parties">
              <div class="card">
                <div class="card-title">Billed From (Provider)</div>
                <div><strong>MedCo Healthcare Systems</strong></div>
                <div>Patient Billing &amp; Telehealth Controller</div>
                <div>Helpline: +91-1800-108-MEDCO</div>
                <div>Admin Email: ${escape(OWNER_ADMIN_EMAIL)}</div>
              </div>
              <div class="card">
                <div class="card-title">Billed To (Patient / Payer)</div>
                <div><strong>${escape(rec.patientName || 'MedCo Patient')}</strong></div>
                <div>Email Receipt: ${escape(rec.email || 'patient@medco.in')}</div>
                <div>Account Ref: ${escape(rec.patientId || 'Verified Portal Member')}</div>
                <div>Owner Audit Copy: ${escape(OWNER_ADMIN_EMAIL)}</div>
              </div>
            </div>

            <div class="txn-grid">
              <div class="txn-box">
                <div class="txn-lbl">Order ID</div>
                <div class="txn-val">${escape(rec.orderId)}</div>
              </div>
              <div class="txn-box">
                <div class="txn-lbl">Transaction / Auth ID</div>
                <div class="txn-val">${escape(rec.paymentId)}</div>
              </div>
              <div class="txn-box">
                <div class="txn-lbl">Payment Method</div>
                <div class="txn-val">${escape(rec.paymentDetail || rec.method || 'UPI')}</div>
              </div>
              <div class="txn-box">
                <div class="txn-lbl">Security Status</div>
                <div class="txn-val" style="color:#059669;">HMAC-SHA256 Verified</div>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width:32px;">#</th>
                  <th>Clinical Service / Telemetry Package &amp; Scope</th>
                  <th>SAC</th>
                  <th>Validity</th>
                  <th class="num">Base Rate</th>
                  <th class="num">Discount</th>
                  <th class="num">Total (INR)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>01</td>
                  <td>
                    <div class="item-title">${escape(rec.description)}</div>
                    <div class="item-desc">Category: ${escape(rec.category || 'Clinical Healthcare')} • ${escape(serviceScope)}</div>
                  </td>
                  <td>${escape(sacCode)}</td>
                  <td>${escape(durationLabel)}</td>
                  <td class="num">₹${baseAmount.toFixed(2)}</td>
                  <td class="num">${discountAmount > 0 ? `-₹${discountAmount.toFixed(2)}` : '₹0.00'}</td>
                  <td class="num"><strong>₹${netAmount.toFixed(2)}</strong></td>
                </tr>
              </tbody>
            </table>

            <div class="summary-wrap">
              <div>
                <div class="mail-box">
                  <strong>Dual Email Confirmation Dispatched</strong><br />
                  • Patient Receipt Sent To: <strong>${escape(rec.email)}</strong><br />
                  • Platform Owner Copy Sent To: <strong>${escape(OWNER_ADMIN_EMAIL)}</strong><br />
                  • Signature Hash: <code style="font-size:10.5px;">${sigPreview}</code>
                </div>
                <div class="words">Amount in Words: ${escape(amountToWordsInr(netAmount))}</div>
              </div>

              <div class="totals">
                <div class="tot-row"><span>Service Subtotal</span><span>₹${baseAmount.toFixed(2)}</span></div>
                <div class="tot-row"><span>Promo / Benefit${rec.promoCode ? ` (${escape(rec.promoCode)})` : ''}</span><span>${discountAmount > 0 ? `-₹${discountAmount.toFixed(2)}` : '₹0.00'}</span></div>
                <div class="tot-row"><span>Platform &amp; Gateway Fee</span><span>₹0.00 (Waived)</span></div>
                <div class="tot-row"><span>CGST / SGST (Medical Exempt)</span><span>₹0.00 (0%)</span></div>
                <div class="tot-grand"><span>Total Paid</span><span>₹${netAmount.toFixed(2)}</span></div>
              </div>
            </div>

            <div class="sign-row">
              <div style="max-width:460px;line-height:1.55;">
                <strong>Terms &amp; Clinical Notes:</strong><br />
                1. Healthcare &amp; diagnostic consultations qualify under GST exemption Notification No. 12/2017.<br />
                2. This is a cryptographically verified electronic invoice; no physical signature required.<br />
                3. For emergency medical assistance in India, immediately dial <strong>112 / 108</strong>.
              </div>
              <div class="sign-box">
                <div style="font-family:Georgia,serif;font-style:italic;font-size:15px;color:#0f766e;margin-bottom:4px;">MedCo Digital Seal</div>
                <div class="sign-title">Authorized Billing Controller</div>
                <div>MedCo Smart Healthcare Platform</div>
              </div>
            </div>
          </div>
        </div>
        <script>window.print();</script>
      </body>
    </html>
  `);
  win.document.close();
}

export default function PaymentsPortalView({
  currentBooking,
  payments = [],
  paymentMethod,
  onSelectMethod,
  onCompleteBookingPayment,
  onDirectCheckout,
  onResendReceipt,
  latestConfirmedOrder,
  processing,
  userSession,
  profile,
  onToast
}) {
  const defaultEmail = typeof userSession === 'object' ? userSession?.identifier || '' : userSession || '';
  const defaultName = typeof userSession === 'object' ? userSession?.name || '' : '';

  const [selectedPkg, setSelectedPkg] = useState(CLINICAL_CARE_PACKAGES[0]);
  const [billingName, setBillingName] = useState(defaultName || 'Rahul Sharma');
  const [billingEmail, setBillingEmail] = useState(defaultEmail || 'patient@medco.in');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [gatewayModalOpen, setGatewayModalOpen] = useState(false);

  // Interactive Gateway Inputs (Krishi-Sarthi / Razorpay style)
  const [upiId, setUpiId] = useState('patient@okaxis');
  const [upiApp, setUpiApp] = useState('Google Pay');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExpiry, setCardExpiry] = useState('08/29');
  const [cardCvv, setCardCvv] = useState('424');
  const [cardHolder, setCardHolder] = useState(defaultName || 'Rahul Sharma');
  const [bankName, setBankName] = useState('HDFC Bank');
  const [walletName, setWalletName] = useState('Amazon Pay');
  const [pmjayCardId, setPmjayCardId] = useState(profile?.pmjayBeneficiaryId || 'PMJAY-WB-2026-8419');
  const [abhaNumber, setAbhaNumber] = useState(profile?.abhaNumber || '');
  const [pmjayScheme, setPmjayScheme] = useState('National Health Authority PM-JAY (₹5L Cover)');

  useEffect(() => {
    if (profile?.pmjayBeneficiaryId) setPmjayCardId(profile.pmjayBeneficiaryId);
    if (profile?.abhaNumber) setAbhaNumber(profile.abhaNumber);
  }, [profile?.pmjayBeneficiaryId, profile?.abhaNumber]);

  useEffect(() => {
    if (defaultName) {
      setBillingName(defaultName);
      setCardHolder(defaultName);
    }
    if (defaultEmail) setBillingEmail(defaultEmail);
  }, [defaultName, defaultEmail]);

  const activeMode = currentBooking ? 'booking' : 'package';
  const checkoutTitle = activeMode === 'booking'
    ? `${currentBooking.selectedDoctor} (${currentBooking.speciality})`
    : selectedPkg.title;
  const baseAmount = activeMode === 'booking' ? (currentBooking.fee || 399) : selectedPkg.price;
  const discountAmount = appliedPromo
    ? Math.min(
        baseAmount - 1,
        appliedPromo.type === 'percent'
          ? Math.round((baseAmount * appliedPromo.value) / 100)
          : appliedPromo.value
      )
    : 0;
  const checkoutAmount = Math.max(1, baseAmount - discountAmount);
  const totalSpent = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setAppliedPromo(null);
      return;
    }
    const found = PROMO_CODES[code];
    if (!found) {
      if (onToast) onToast('Invalid promo code. Try MEDCO20, HEALTH50, or FIRST100.', 'warning');
      return;
    }
    setAppliedPromo({ code, ...found });
    if (onToast) onToast(`Applied ${code} (${found.label})!`, 'success');
  };

  const handleOpenGateway = (e) => {
    e.preventDefault();
    if (!billingEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billingEmail.trim())) {
      if (onToast) onToast('Enter a valid email address for receipt delivery.', 'error');
      return;
    }
    setGatewayModalOpen(true);
  };

  const handleConfirmGatewayPay = async (e) => {
    e.preventDefault();
    if (paymentMethod === 'upi' && !upiId.includes('@')) {
      if (onToast) onToast('Enter a valid UPI ID (e.g. name@okaxis).', 'error');
      return;
    }
    if (paymentMethod === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12 || cardCvv.trim().length < 3) {
        if (onToast) onToast('Enter a valid card number and 3-digit CVV.', 'error');
        return;
      }
    }
    if (paymentMethod === 'pmjay') {
      const abhaDigits = abhaNumber.replace(/\D/g, '');
      if (pmjayCardId.trim().length < 6 && abhaDigits.length !== 14) {
        if (onToast) onToast('Enter a valid PM-JAY Card / Family ID (min 6 chars) or 14-digit ABHA Number.', 'error');
        return;
      }
    }

    const isPmjay = paymentMethod === 'pmjay';
    const cardDigits = cardNumber.replace(/\D/g, '');
    const paymentDetail =
      paymentMethod === 'upi'
        ? `UPI (${upiApp} • ${upiId})`
        : paymentMethod === 'card'
        ? `Card (•••• ${cardDigits.slice(-4) || '4242'})`
        : paymentMethod === 'netbanking'
        ? `NetBanking (${bankName})`
        : paymentMethod === 'pmjay'
        ? `Ayushman PM-JAY (${pmjayCardId.trim() || abhaNumber.trim()})`
        : `Wallet (${walletName})`;

    if (activeMode === 'booking') {
      await onCompleteBookingPayment({
        email: billingEmail.trim(),
        patientName: currentBooking.patientName || billingName.trim(),
        finalAmount: isPmjay ? 0 : checkoutAmount,
        baseAmount,
        discountAmount: isPmjay ? baseAmount : discountAmount,
        promoCode: isPmjay ? 'PMJAY-CASHLESS' : (appliedPromo?.code || null),
        paymentDetail,
        pmjayCardId: isPmjay ? pmjayCardId.trim() : null,
        abhaNumber: isPmjay ? abhaNumber.trim() : null,
        serviceNotes: `Scheduled ${currentBooking.visitMode || 'Telehealth'} on ${currentBooking.date || 'Upcoming'} (${currentBooking.timeSlot || 'Slot'})`
      });
    } else {
      await onDirectCheckout({
        pkg: { ...selectedPkg, price: isPmjay ? 0 : checkoutAmount, basePrice: baseAmount },
        patientName: billingName.trim() || 'MedCo Patient',
        email: billingEmail.trim(),
        method: paymentMethod,
        promoCode: isPmjay ? 'PMJAY-CASHLESS' : (appliedPromo?.code || null),
        discountAmount: isPmjay ? baseAmount : discountAmount,
        paymentDetail,
        pmjayCardId: isPmjay ? pmjayCardId.trim() : null,
        abhaNumber: isPmjay ? abhaNumber.trim() : null
      });
    }
    setGatewayModalOpen(false);
  };

  const recentConfirmed = latestConfirmedOrder || payments[0] || null;

  return (
    <div className="medco-section-wrap">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '14px', marginBottom: '20px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-heading)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CreditCardIcon size={22} /> MedCo Payment Portal &amp; Billing
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', margin: 0 }}>
            Krishi-Sarthi-grade Razorpay checkout, promo credits, HMAC-SHA256 verification, and automatic dual email delivery to you &amp; {OWNER_ADMIN_EMAIL}.
          </p>
        </div>
        <span className="medco-status-chip online">
          <LockIcon size={12} /> 256-Bit Encrypted &amp; Dual Email Active
        </span>
      </div>

      {/* Latest Order Confirmed Banner (Krishi-Sarthi Order Confirmation Style) */}
      {recentConfirmed && (
        <div
          className="medco-surface tabular-nums"
          style={{
            padding: '18px 22px',
            marginBottom: '22px',
            borderLeft: '4px solid var(--bg-accent)',
            background: 'var(--bg-emerald-soft)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px'
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '15px', color: 'var(--text-heading)' }}>
              <CheckCircleIcon size={17} /> Order Confirmed ({recentConfirmed.orderId}) • {recentConfirmed.invoiceNo}
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Paid <strong>₹{recentConfirmed.amount}</strong> via <strong>{recentConfirmed.method}</strong> • Receipt mailed to{' '}
              <strong>{recentConfirmed.email}</strong> &amp; <strong>{OWNER_ADMIN_EMAIL}</strong>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="medco-btn-secondary" style={{ padding: '7px 12px', fontSize: '12px' }} onClick={() => printPaymentReceipt(recentConfirmed)}>
              <DownloadIcon size={14} /> Download PDF
            </button>
            {onResendReceipt && (
              <button type="button" className="medco-btn-primary" style={{ padding: '7px 12px', fontSize: '12px' }} onClick={() => onResendReceipt(recentConfirmed)}>
                <MailIcon size={14} /> Resend Dual Mail
              </button>
            )}
          </div>
        </div>
      )}

      {/* Billing KPI Strip */}
      <div className="medco-features-grid tabular-nums" style={{ marginTop: 0, marginBottom: '24px' }}>
        <div className="medco-surface" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>Total Paid</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-heading)', marginTop: '4px' }}>₹{totalSpent.toLocaleString()}</div>
        </div>
        <div className="medco-surface" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>Verified Invoices</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--bg-accent)', marginTop: '4px' }}>{payments.length}</div>
        </div>
        <div className="medco-surface" style={{ padding: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>Active Checkout</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-heading)', marginTop: '6px' }}>
            {activeMode === 'booking' ? `Appointment Due • ₹${checkoutAmount}` : `Care Package • ₹${checkoutAmount}`}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: '22px', alignItems: 'start' }}>
        {/* Left: Checkout Order & Promo Builder */}
        <div className="medco-surface" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: 'var(--text-heading)' }}>
              {activeMode === 'booking' ? 'Complete Appointment Payment' : 'Select Clinical Service / Plan'}
            </h2>
            <ShieldIcon size={17} />
          </div>

          {activeMode !== 'booking' && (
            <div style={{ display: 'grid', gap: '8px', marginBottom: '18px' }}>
              {CLINICAL_CARE_PACKAGES.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setSelectedPkg(pkg)}
                  style={{
                    textAlign: 'left',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: selectedPkg.id === pkg.id ? '1.5px solid var(--bg-accent)' : '1px solid var(--border-color)',
                    background: selectedPkg.id === pkg.id ? 'var(--bg-emerald-soft)' : 'var(--bg-subtle)',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                    <strong style={{ fontSize: '13.5px', color: 'var(--text-heading)' }}>{pkg.title}</strong>
                    <span className="tabular-nums" style={{ fontWeight: 800, color: 'var(--bg-accent)', fontSize: '14px' }}>₹{pkg.price}</span>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px' }}>{pkg.desc}</div>
                </button>
              ))}
            </div>
          )}

          {activeMode === 'booking' && (
            <div className="tabular-nums" style={{ background: 'var(--bg-subtle)', padding: '14px', borderRadius: '10px', marginBottom: '16px', border: '1px solid var(--border-color)', fontSize: '13px', lineHeight: 1.65 }}>
              <div><strong>Order ID:</strong> {currentBooking.orderId}</div>
              <div><strong>Doctor:</strong> {currentBooking.selectedDoctor} ({currentBooking.speciality})</div>
              <div><strong>Patient:</strong> {currentBooking.patientName}</div>
              <div><strong>Schedule:</strong> {currentBooking.date} | {currentBooking.timeSlot}</div>
            </div>
          )}

          <form onSubmit={handleOpenGateway} style={{ display: 'grid', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Patient / Payer Name</label>
                <input
                  required
                  className="medco-input"
                  value={billingName}
                  onChange={(e) => setBillingName(e.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Receipt Email Address *</label>
                <input
                  required
                  type="email"
                  className="medco-input"
                  value={billingEmail}
                  onChange={(e) => setBillingEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            </div>

            {/* Promo Credit Row */}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input
                className="medco-input"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value)}
                placeholder="Promo code (try MEDCO20 or HEALTH50)"
                style={{ flex: 1 }}
              />
              <button type="button" className="medco-btn-secondary" onClick={handleApplyPromo} style={{ padding: '9px 14px', fontSize: '12.5px' }}>
                Apply
              </button>
            </div>

            {/* Itemized Order Breakdown */}
            <div className="tabular-nums" style={{ background: 'var(--bg-subtle)', borderRadius: '10px', padding: '12px 14px', border: '1px solid var(--border-color)', fontSize: '12.5px', display: 'grid', gap: '5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>{checkoutTitle}</span>
                <strong>₹{baseAmount}</strong>
              </div>
              {discountAmount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--bg-accent)' }}>
                  <span>Promo ({appliedPromo?.code})</span>
                  <strong>-₹{discountAmount}</strong>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Clinical Tax / GST</span>
                <span style={{ color: 'var(--bg-accent)', fontWeight: 700 }}>Exempt (₹0)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '6px', marginTop: '2px', fontSize: '15px' }}>
                <strong style={{ color: 'var(--text-heading)' }}>Total Payable</strong>
                <strong style={{ color: 'var(--text-heading)', fontSize: '18px' }}>₹{checkoutAmount}</strong>
              </div>
            </div>

            <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--bg-emerald-soft)', padding: '8px 10px', borderRadius: '8px' }}>
              <MailIcon size={14} />
              <span>Order updates &amp; PDF receipt auto-sent to <strong>{billingEmail || 'your email'}</strong> &amp; <strong>{OWNER_ADMIN_EMAIL}</strong>.</span>
            </div>

            <button type="submit" disabled={processing} className="medco-btn-primary" style={{ width: '100%' }}>
              {processing ? 'Verifying Signature...' : `Proceed to Pay ₹${checkoutAmount}`} <ArrowRightIcon size={15} />
            </button>

            <button
              type="button"
              disabled={processing}
              className="medco-btn-secondary"
              style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px', borderColor: '#f59e0b' }}
              onClick={() => {
                if (!billingEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billingEmail.trim())) {
                  if (onToast) onToast('Enter a valid email address for receipt delivery.', 'error');
                  return;
                }
                onSelectMethod('pmjay');
                setGatewayModalOpen(true);
              }}
            >
              <img src="/images/ayushman-logo.png" alt="Ayushman Bharat PM-JAY" style={{ width: '20px', height: '20px', objectFit: 'contain' }} />
              <span>Pay ₹0 with Ayushman Bharat (PM-JAY Cashless)</span>
            </button>
          </form>
        </div>

        {/* Right: Verified Transaction History & Printable Receipts */}
        <div className="medco-surface" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: 'var(--text-heading)' }}>
              Verified Invoices &amp; Receipts
            </h2>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>Auto-emailed to User + Owner</span>
          </div>

          {payments.length === 0 ? (
            <div style={{ padding: '28px 16px', textAlign: 'center', background: 'var(--bg-subtle)', borderRadius: '10px', border: '1px dashed var(--border-strong)', color: 'var(--text-muted)', fontSize: '13px' }}>
              <SparklesIcon size={18} />
              <div style={{ marginTop: '8px', fontWeight: 600 }}>No payments completed yet.</div>
              <div style={{ marginTop: '4px', fontSize: '12px' }}>Complete a consultation payment or select a clinical plan to launch checkout and dispatch dual email receipts.</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {payments.map((pay) => (
                <div
                  key={pay.id || pay.paymentId}
                  className="tabular-nums"
                  style={{ padding: '14px', borderRadius: '10px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '13.5px', color: 'var(--text-heading)' }}>{pay.invoiceNo}</div>
                      <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>{pay.description}</div>
                    </div>
                    <span className="medco-status-chip online">
                      <CheckCircleIcon size={12} /> ₹{pay.amount}
                    </span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '10px' }}>
                    {pay.method} • Order: <code>{pay.orderId}</code> • {new Date(pay.createdAt).toLocaleString('en-IN')}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="medco-btn-secondary"
                      style={{ padding: '6px 12px', fontSize: '12px' }}
                      onClick={() => printPaymentReceipt(pay)}
                    >
                      <DownloadIcon size={14} /> Download Receipt PDF
                    </button>
                    {onResendReceipt && (
                      <button
                        type="button"
                        className="medco-btn-login"
                        style={{ padding: '6px 11px', fontSize: '12px' }}
                        onClick={() => onResendReceipt(pay)}
                      >
                        <MailIcon size={13} /> Resend Mail
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Krishi-Sarthi / Razorpay-Style Interactive Payment Gateway Modal */}
      {gatewayModalOpen && (
        <div
          className="medco-auth-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="MedCo Secure Payment Gateway"
          onClick={(e) => { if (e.target === e.currentTarget) setGatewayModalOpen(false); }}
        >
          <div className="medco-auth-shell" style={{ maxWidth: '820px' }} onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setGatewayModalOpen(false)} aria-label="Close checkout gateway" className="medco-auth-close">
              ✕
            </button>

            {/* Left Dark Summary Panel */}
            <aside className="medco-auth-aside" style={{ justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#99f6e4' }}>
                  MedCo Trusted Pay
                </div>
                <div style={{ fontSize: '30px', fontWeight: 800, color: '#ffffff', marginTop: '6px' }} className="tabular-nums">
                  {paymentMethod === 'pmjay' ? '₹0 (PM-JAY)' : `₹${checkoutAmount}`}
                </div>
                <div style={{ fontSize: '13px', color: '#cbd5e1', marginTop: '4px' }}>{checkoutTitle}</div>

                <div style={{ marginTop: '20px', padding: '12px', borderRadius: '10px', background: 'rgba(255,255,255,0.08)', fontSize: '12px', lineHeight: 1.65 }}>
                  <div><strong>Billed To:</strong> {billingName}</div>
                  <div><strong>User Receipt:</strong> {billingEmail}</div>
                  <div><strong>Owner Copy:</strong> {OWNER_ADMIN_EMAIL}</div>
                </div>
              </div>

              <div className="medco-auth-security-box">
                <div className="medco-auth-security-icon">
                  <LockIcon size={16} />
                </div>
                <div>
                  <div className="medco-auth-security-title">HMAC-SHA256 Verified</div>
                  <div className="medco-auth-security-sub">Instant confirmation &amp; dual email invoice on pay</div>
                </div>
              </div>
            </aside>

            {/* Right Payment Methods Form */}
            <div className="medco-auth-main">
              <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--bg-accent)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
                Select Payment Option
              </div>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '20px', fontWeight: 800, color: 'var(--text-heading)' }}>
                Complete Order Checkout
              </h3>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(76px, 1fr))', gap: '6px', marginBottom: '16px' }}>
                {[
                  { id: 'upi', label: 'UPI / QR' },
                  { id: 'card', label: 'Card' },
                  { id: 'netbanking', label: 'NetBank' },
                  { id: 'wallet', label: 'Wallet' },
                  { id: 'pmjay', label: 'PM-JAY' }
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMethod(m.id)}
                    style={{
                      padding: '8px 6px',
                      borderRadius: '8px',
                      border: paymentMethod === m.id ? '1.5px solid var(--bg-accent)' : '1px solid var(--border-strong)',
                      background: paymentMethod === m.id ? 'var(--bg-emerald-soft)' : 'var(--bg-subtle)',
                      color: paymentMethod === m.id ? 'var(--bg-accent)' : 'var(--text-primary)',
                      fontWeight: 700,
                      fontSize: '12px',
                      cursor: 'pointer'
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleConfirmGatewayPay} style={{ display: 'grid', gap: '12px' }}>
                {paymentMethod === 'upi' && (
                  <div style={{ background: 'var(--bg-subtle)', padding: '14px', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'grid', gap: '10px' }}>
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                      <svg width="64" height="64" viewBox="0 0 64 64" style={{ background: '#fff', padding: '5px', borderRadius: '8px', flexShrink: 0, border: '1px solid #cbd5e1' }} aria-label="MedCo UPI QR">
                        <rect x="6" y="6" width="16" height="16" fill="#0f172a" />
                        <rect x="10" y="10" width="8" height="8" fill="#fff" />
                        <rect x="42" y="6" width="16" height="16" fill="#0f172a" />
                        <rect x="46" y="10" width="8" height="8" fill="#fff" />
                        <rect x="6" y="42" width="16" height="16" fill="#0f172a" />
                        <rect x="10" y="46" width="8" height="8" fill="#fff" />
                        <rect x="28" y="8" width="6" height="6" fill="#0f766e" />
                        <rect x="28" y="20" width="8" height="8" fill="#0f172a" />
                        <rect x="28" y="34" width="10" height="6" fill="#0f766e" />
                        <rect x="42" y="28" width="12" height="8" fill="#0f172a" />
                        <rect x="30" y="46" width="14" height="10" fill="#0f172a" />
                      </svg>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-heading)' }}>Scan QR or Pay via UPI App</div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                          {['Google Pay', 'PhonePe', 'Paytm', 'BHIM'].map((app) => (
                            <button
                              key={app}
                              type="button"
                              onClick={() => setUpiApp(app)}
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                padding: '3px 8px',
                                borderRadius: '9999px',
                                border: upiApp === app ? '1px solid var(--bg-accent)' : '1px solid var(--border-color)',
                                background: upiApp === app ? 'var(--bg-emerald-soft)' : 'var(--bg-card)',
                                color: 'var(--text-heading)',
                                cursor: 'pointer'
                              }}
                            >
                              {app}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>UPI ID ({upiApp})</label>
                      <input className="medco-input" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="name@okaxis" />
                    </div>
                  </div>
                )}

                {paymentMethod === 'card' && (
                  <div style={{ background: 'var(--bg-subtle)', padding: '14px', borderRadius: '12px', border: '1px solid var(--border-color)', display: 'grid', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Card Number</label>
                      <input className="medco-input tabular-nums" value={cardNumber} onChange={(e) => setCardNumber(e.target.value)} placeholder="4242 4242 4242 4242" />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Expiry (MM/YY)</label>
                        <input className="medco-input tabular-nums" value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value)} placeholder="08/29" />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>CVV</label>
                        <input className="medco-input tabular-nums" maxLength={4} value={cardCvv} onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, ''))} placeholder="424" />
                      </div>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>Cardholder Name</label>
                      <input className="medco-input" value={cardHolder} onChange={(e) => setCardHolder(e.target.value)} placeholder="Full name on card" />
                    </div>
                  </div>
                )}

                {paymentMethod === 'netbanking' && (
                  <div style={{ background: 'var(--bg-subtle)', padding: '14px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                    <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '6px' }}>Select Popular Bank</label>
                    <select className="medco-select" value={bankName} onChange={(e) => setBankName(e.target.value)}>
                      <option value="HDFC Bank">HDFC Bank</option>
                      <option value="ICICI Bank">ICICI Bank</option>
                      <option value="State Bank of India">State Bank of India</option>
                      <option value="Axis Bank">Axis Bank</option>
                      <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
                    </select>
                  </div>
                )}

                {paymentMethod === 'wallet' && (
                  <div style={{ background: 'var(--bg-subtle)', padding: '14px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                    <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '6px' }}>Choose Wallet / Desk Option</label>
                    <select className="medco-select" value={walletName} onChange={(e) => setWalletName(e.target.value)}>
                      <option value="Amazon Pay">Amazon Pay Wallet</option>
                      <option value="Mobikwik">Mobikwik</option>
                      <option value="Pay at Clinic Counter">Pay at Clinic Counter (QR Desk)</option>
                    </select>
                  </div>
                )}

                {paymentMethod === 'pmjay' && (
                  <div style={{ background: 'var(--bg-emerald-soft)', padding: '14px', borderRadius: '12px', border: '1px solid var(--bg-accent)', display: 'grid', gap: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img src="/images/ayushman-logo.png" alt="Ayushman Bharat" style={{ width: '26px', height: '26px', objectFit: 'contain', background: '#fff', borderRadius: '6px', padding: '2px' }} />
                        <strong style={{ fontSize: '13px', color: 'var(--text-heading)' }}>Ayushman Bharat PM-JAY Cashless</strong>
                      </div>
                      <span className="medco-status-chip online">₹5,00,000 Family Cover</span>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>PM-JAY Card / Ration Family ID *</label>
                      <input
                        className="medco-input tabular-nums"
                        value={pmjayCardId}
                        onChange={(e) => setPmjayCardId(e.target.value)}
                        placeholder="e.g. PMJAY-WB-2026-8419"
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>14-Digit ABHA Number (Optional)</label>
                        <input
                          className="medco-input tabular-nums"
                          value={abhaNumber}
                          onChange={(e) => setAbhaNumber(e.target.value)}
                          placeholder="91-XXXX-XXXX-XXXX"
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, marginBottom: '4px' }}>State Scheme</label>
                        <select className="medco-select" value={pmjayScheme} onChange={(e) => setPmjayScheme(e.target.value)}>
                          <option value="National Health Authority PM-JAY (₹5L Cover)">NHA PM-JAY (All India)</option>
                          <option value="West Bengal Swasthya Sathi / PM-JAY">WB Swasthya Sathi / PM-JAY</option>
                          <option value="State Senior Citizen Vaya Vandana">Ayushman Vaya Vandana (70+)</option>
                        </select>
                      </div>
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      Academic Sandbox Verification: Eligible cardholders receive <strong>100% cashless waiver (₹0 Patient Co-Pay)</strong> and a verified PM-JAY claim invoice.
                    </div>
                  </div>
                )}

                <button type="submit" disabled={processing} className="medco-btn-primary medco-auth-submit-full">
                  {processing
                    ? 'Authorizing & Sending Dual Email...'
                    : paymentMethod === 'pmjay'
                    ? 'Claim ₹0 Cashless Cover (PM-JAY) →'
                    : `Pay ₹${checkoutAmount} Now →`}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
