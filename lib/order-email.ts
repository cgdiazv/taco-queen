import { Resend } from "resend";
import { siteConfig } from "@/data/site";

export interface OrderEmailItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
}

export interface OrderNotificationInput {
  reference: string;
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  fulfillment?: "pickup" | "delivery";
  timing?: string;
  deliveryAddress?: string;
  paymentMethod?: "counter" | "card";
  items: OrderEmailItem[];
  subtotal?: number;
  tax?: number;
  deliveryFee?: number;
  tip?: number;
  total: number;
  kitchenNotes?: string;
  notes?: string;
}

export interface CateringNotificationInput {
  reference: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  address?: string;
  apt?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  eventDate?: string;
  attendees?: number;
  notes?: string;
}

export interface SendEmailResult {
  sent: boolean;
  id?: string;
  error?: string;
}

export interface DualEmailResult {
  admin: SendEmailResult;
  customer: SendEmailResult;
}

const DEFAULT_SENDER_EMAIL = "notifications@indevasa.com";
const DEFAULT_ADMIN_EMAIL = "info@tacosqueens.com";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMoney(amount: number): string {
  return `$${Number.isFinite(amount) ? amount.toFixed(2) : "0.00"}`;
}

function getAdminEmail(): string {
  return process.env.ORDER_NOTIFICATION_EMAIL?.trim() || DEFAULT_ADMIN_EMAIL;
}

function getFromAddress(displayName: string): string {
  const configured = process.env.RESEND_FROM_EMAIL?.trim();
  if (!configured) {
    return `${displayName} <${DEFAULT_SENDER_EMAIL}>`;
  }
  const match = configured.match(/<([^>]+)>/);
  const bareEmail = match ? match[1].trim() : configured;
  return `${displayName} <${bareEmail}>`;
}

function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return null;
  return new Resend(apiKey);
}

function formatEventAddress(catering: CateringNotificationInput): string {
  const line1 = [catering.address?.trim(), catering.apt?.trim()]
    .filter(Boolean)
    .join(", ");
  const cityState = [catering.city?.trim(), catering.state?.trim()]
    .filter(Boolean)
    .join(", ");
  const line2 = [cityState, catering.zipCode?.trim()].filter(Boolean).join(" ");
  return [line1, line2].filter(Boolean).join(", ");
}

function buildOrderItemsTableHtml(order: OrderNotificationInput): {
  tableHtml: string;
  totalsHtml: string;
} {
  const computedSubtotal =
    typeof order.subtotal === "number"
      ? order.subtotal
      : order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const itemRows = order.items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #f4d8e7;color:#2d1424;font-size:14px;">
          <strong>${item.quantity} &times;</strong> ${escapeHtml(item.name)}
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #f4d8e7;color:#6e4f62;font-size:13px;text-align:right;white-space:nowrap;">
          ${formatMoney(item.price)}
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #f4d8e7;color:#2d1424;font-size:14px;font-weight:700;text-align:right;white-space:nowrap;">
          ${formatMoney(item.price * item.quantity)}
        </td>
      </tr>`
    )
    .join("");

  const summaryRows: string[] = [
    `<tr>
      <td style="padding:5px 0;color:#6e4f62;font-size:13px;">Subtotal</td>
      <td style="padding:5px 0;color:#2d1424;font-size:13px;text-align:right;">${formatMoney(computedSubtotal)}</td>
    </tr>`,
  ];

  if (typeof order.tax === "number" && order.tax > 0) {
    summaryRows.push(`
    <tr>
      <td style="padding:5px 0;color:#6e4f62;font-size:13px;">Tax</td>
      <td style="padding:5px 0;color:#2d1424;font-size:13px;text-align:right;">${formatMoney(order.tax)}</td>
    </tr>`);
  }

  if (typeof order.deliveryFee === "number" && order.deliveryFee > 0) {
    summaryRows.push(`
    <tr>
      <td style="padding:5px 0;color:#6e4f62;font-size:13px;">Delivery Fee</td>
      <td style="padding:5px 0;color:#2d1424;font-size:13px;text-align:right;">${formatMoney(order.deliveryFee)}</td>
    </tr>`);
  }

  if (typeof order.tip === "number" && order.tip > 0) {
    summaryRows.push(`
    <tr>
      <td style="padding:5px 0;color:#6e4f62;font-size:13px;">Kitchen Tip</td>
      <td style="padding:5px 0;color:#2d1424;font-size:13px;text-align:right;">${formatMoney(order.tip)}</td>
    </tr>`);
  }

  const tableHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #f4d8e7;">
      <thead>
        <tr style="background-color:#fff0f8;">
          <th align="left" style="padding:10px 12px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#2d1424;border-bottom:1px solid #f4d8e7;">
            Item
          </th>
          <th align="right" style="padding:10px 12px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#2d1424;border-bottom:1px solid #f4d8e7;">
            Unit
          </th>
          <th align="right" style="padding:10px 12px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#2d1424;border-bottom:1px solid #f4d8e7;">
            Total
          </th>
        </tr>
      </thead>
      <tbody>
        ${itemRows}
      </tbody>
    </table>`;

  const totalsHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:16px;">
      ${summaryRows.join("")}
      <tr>
        <td style="padding:12px 0 4px;border-top:2px solid #2d1424;font-size:16px;font-weight:800;color:#2d1424;">
          Order Total
        </td>
        <td style="padding:12px 0 4px;border-top:2px solid #2d1424;font-size:18px;font-weight:800;color:#ff6fb8;text-align:right;">
          ${formatMoney(order.total)}
        </td>
      </tr>
    </table>`;

  return { tableHtml, totalsHtml };
}

function buildAdminOrderHtml(order: OrderNotificationInput): string {
  const fulfillmentLabel =
    order.fulfillment === "delivery" ? "Local Delivery" : "Pickup";
  const paymentLabel =
    order.paymentMethod === "card"
      ? "Card / Digital Wallet"
      : "Pay at Pickup";
  const { tableHtml, totalsHtml } = buildOrderItemsTableHtml(order);
  const displayNotes = order.kitchenNotes?.trim() || order.notes?.trim() || "";

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>New Order ${escapeHtml(order.reference)}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#fff5fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2d1424;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background-color:#ffffff;border:1px solid #f4c6de;">
      <tr>
        <td style="background-color:#ff6fb8;padding:24px 28px;color:#ffffff;">
          <div style="font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;opacity:0.95;">
            Taco Queen &middot; New Online Order
          </div>
          <div style="margin-top:6px;font-size:26px;font-weight:800;letter-spacing:0.3px;">
            Order ${escapeHtml(order.reference)}
          </div>
          <div style="margin-top:6px;font-size:14px;">
            ${escapeHtml(fulfillmentLabel)}${order.timing ? ` &middot; ${escapeHtml(order.timing)}` : ""} &middot; Total: <strong>${formatMoney(order.total)}</strong>
          </div>
        </td>
      </tr>

      <tr>
        <td style="padding:24px 28px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:22px;background-color:#fff8fc;border:1px solid #f4d8e7;">
            <tr>
              <td style="padding:16px 18px;vertical-align:top;width:50%;">
                <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8c5a75;margin-bottom:8px;">
                  Customer
                </div>
                <div style="font-size:14px;font-weight:700;color:#2d1424;">
                  ${escapeHtml(order.customerName)}
                </div>
                <div style="margin-top:4px;font-size:13px;color:#2d1424;">
                  Phone: <a href="tel:${escapeHtml(order.customerPhone.replace(/[^\d+]/g, ""))}" style="color:#e6529d;text-decoration:none;">${escapeHtml(order.customerPhone)}</a>
                </div>
                ${
                  order.customerEmail
                    ? `<div style="margin-top:4px;font-size:13px;color:#2d1424;">Email: <a href="mailto:${escapeHtml(order.customerEmail)}" style="color:#e6529d;text-decoration:none;">${escapeHtml(order.customerEmail)}</a></div>`
                    : ""
                }
              </td>
              <td style="padding:16px 18px;vertical-align:top;width:50%;border-left:1px solid #f4d8e7;">
                <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8c5a75;margin-bottom:8px;">
                  Fulfillment &amp; Payment
                </div>
                <div style="font-size:14px;font-weight:700;color:#2d1424;">
                  ${escapeHtml(fulfillmentLabel)}
                </div>
                ${
                  order.timing
                    ? `<div style="margin-top:4px;font-size:13px;color:#2d1424;">When: ${escapeHtml(order.timing)}</div>`
                    : ""
                }
                <div style="margin-top:4px;font-size:13px;color:#2d1424;">
                  Payment: ${escapeHtml(paymentLabel)}
                </div>
                ${
                  order.deliveryAddress
                    ? `<div style="margin-top:6px;font-size:13px;color:#6e4f62;">Address: ${escapeHtml(order.deliveryAddress)}</div>`
                    : ""
                }
              </td>
            </tr>
          </table>

          <div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#2d1424;margin-bottom:10px;">
            Items Ordered
          </div>
          ${tableHtml}
          ${totalsHtml}

          ${
            displayNotes
              ? `<div style="margin-top:20px;padding:14px 16px;background-color:#fff8fc;border-left:4px solid #ff6fb8;">
                  <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8c5a75;margin-bottom:4px;">
                    Special Instructions
                  </div>
                  <div style="font-size:13px;color:#2d1424;line-height:1.5;">
                    ${escapeHtml(displayNotes)}
                  </div>
                </div>`
              : ""
          }
        </td>
      </tr>

      <tr>
        <td style="background-color:#2d1424;padding:14px 28px;color:#f4d8e7;font-size:12px;text-align:center;">
          Taco Queen Online Ordering &middot; Manage orders in the Admin Dashboard
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildCustomerOrderHtml(order: OrderNotificationInput): string {
  const fulfillmentLabel =
    order.fulfillment === "delivery"
      ? "Local Delivery"
      : "Pickup at Taco Queen";
  const paymentLabel =
    order.paymentMethod === "card"
      ? "Card / Digital Wallet"
      : "Pay at Pickup (Cash or Card)";
  const { tableHtml, totalsHtml } = buildOrderItemsTableHtml(order);
  const kitchenNote = order.kitchenNotes?.trim() || "";

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Order Confirmed ${escapeHtml(order.reference)}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#fff5fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2d1424;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background-color:#ffffff;border:1px solid #f4c6de;">
      <tr>
        <td style="background-color:#ff6fb8;padding:26px 28px;color:#ffffff;">
          <div style="font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;opacity:0.95;">
            Taco Queen &middot; Order Confirmed
          </div>
          <div style="margin-top:6px;font-size:26px;font-weight:800;">
            Thank you, ${escapeHtml(order.customerName)}!
          </div>
          <div style="margin-top:6px;font-size:14px;">
            Your order <strong>${escapeHtml(order.reference)}</strong> has been received and is being prepared fresh in our kitchen.
          </div>
        </td>
      </tr>

      <tr>
        <td style="padding:24px 28px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:22px;background-color:#fff8fc;border:1px solid #f4d8e7;">
            <tr>
              <td style="padding:16px 18px;vertical-align:top;width:50%;">
                <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8c5a75;margin-bottom:8px;">
                  Fulfillment
                </div>
                <div style="font-size:14px;font-weight:700;color:#2d1424;">
                  ${escapeHtml(fulfillmentLabel)}
                </div>
                ${
                  order.timing
                    ? `<div style="margin-top:4px;font-size:13px;color:#2d1424;">${escapeHtml(order.timing)}</div>`
                    : ""
                }
                ${
                  order.deliveryAddress
                    ? `<div style="margin-top:6px;font-size:13px;color:#6e4f62;">${escapeHtml(order.deliveryAddress)}</div>`
                    : `<div style="margin-top:8px;font-size:13px;"><a href="${escapeHtml(siteConfig.mapUrl)}" style="color:#e6529d;font-weight:700;text-decoration:underline;">Get Directions on Google Maps</a></div>`
                }
              </td>
              <td style="padding:16px 18px;vertical-align:top;width:50%;border-left:1px solid #f4d8e7;">
                <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8c5a75;margin-bottom:8px;">
                  Payment &amp; Updates
                </div>
                <div style="font-size:13px;color:#2d1424;">
                  <strong>Payment:</strong> ${escapeHtml(paymentLabel)}
                </div>
                <div style="margin-top:4px;font-size:13px;color:#2d1424;">
                  <strong>Phone:</strong> ${escapeHtml(order.customerPhone)}
                </div>
                <div style="margin-top:6px;font-size:12px;color:#6e4f62;">
                  Need help with your order? Call our Taco Stand at <a href="tel:${escapeHtml(siteConfig.tacoStandPhone.replace(/[^\d+]/g, ""))}" style="color:#e6529d;text-decoration:none;font-weight:700;">${escapeHtml(siteConfig.tacoStandPhone)}</a>.
                </div>
              </td>
            </tr>
          </table>

          <div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#2d1424;margin-bottom:10px;">
            Your Order Summary
          </div>
          ${tableHtml}
          ${totalsHtml}

          ${
            kitchenNote
              ? `<div style="margin-top:20px;padding:14px 16px;background-color:#fff8fc;border-left:4px solid #ff6fb8;">
                  <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8c5a75;margin-bottom:4px;">
                    Your Kitchen Notes
                  </div>
                  <div style="font-size:13px;color:#2d1424;line-height:1.5;">
                    ${escapeHtml(kitchenNote)}
                  </div>
                </div>`
              : ""
          }
        </td>
      </tr>

      <tr>
        <td style="background-color:#2d1424;padding:16px 28px;color:#f4d8e7;font-size:12px;text-align:center;line-height:1.6;">
          <strong>${escapeHtml(siteConfig.name)}</strong> &middot; ${escapeHtml(siteConfig.hours.days)} ${escapeHtml(siteConfig.hours.time)}<br />
          Taco Stand: ${escapeHtml(siteConfig.tacoStandPhone)} &middot; Catering: ${escapeHtml(siteConfig.cateringPhone)}
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildOrderText(
  order: OrderNotificationInput,
  audience: "admin" | "customer"
): string {
  const fulfillmentLabel =
    order.fulfillment === "delivery" ? "Local Delivery" : "Pickup";
  const paymentLabel =
    order.paymentMethod === "card"
      ? "Card / Digital Wallet"
      : "Pay at Pickup";

  const heading =
    audience === "admin"
      ? `NEW TACO QUEEN ORDER — ${order.reference}`
      : `TACO QUEEN ORDER CONFIRMED — ${order.reference}`;

  const lines = [
    heading,
    `========================================`,
    ...(audience === "customer"
      ? [
          `Hi ${order.customerName}, thank you for your order! Your food is being prepared fresh in our kitchen.`,
          ``,
        ]
      : [
          `Customer: ${order.customerName}`,
          `Phone: ${order.customerPhone}`,
          ...(order.customerEmail ? [`Email: ${order.customerEmail}`] : []),
        ]),
    `Fulfillment: ${fulfillmentLabel}${order.timing ? ` (${order.timing})` : ""}`,
    ...(order.deliveryAddress ? [`Address: ${order.deliveryAddress}`] : []),
    `Payment: ${paymentLabel}`,
    ``,
    `ITEMS:`,
    ...order.items.map(
      (item) =>
        `- ${item.quantity} x ${item.name} (${formatMoney(item.price)} each) = ${formatMoney(item.price * item.quantity)}`
    ),
    ``,
    ...(typeof order.subtotal === "number"
      ? [`Subtotal: ${formatMoney(order.subtotal)}`]
      : []),
    ...(typeof order.tax === "number" && order.tax > 0
      ? [`Tax: ${formatMoney(order.tax)}`]
      : []),
    ...(typeof order.deliveryFee === "number" && order.deliveryFee > 0
      ? [`Delivery Fee: ${formatMoney(order.deliveryFee)}`]
      : []),
    ...(typeof order.tip === "number" && order.tip > 0
      ? [`Tip: ${formatMoney(order.tip)}`]
      : []),
    `TOTAL: ${formatMoney(order.total)}`,
  ];

  const displayNotes =
    audience === "customer"
      ? order.kitchenNotes?.trim() || ""
      : order.kitchenNotes?.trim() || order.notes?.trim() || "";
  if (displayNotes) {
    lines.push(``, `NOTES:`, displayNotes);
  }

  if (audience === "customer") {
    lines.push(
      ``,
      `Questions about your order? Call us at ${siteConfig.tacoStandPhone} or reply to this email.`,
      `Hours: ${siteConfig.hours.days}, ${siteConfig.hours.time}`
    );
  }

  return lines.join("\n");
}

function buildAdminCateringHtml(catering: CateringNotificationInput): string {
  const fullAddress = formatEventAddress(catering);

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>New Catering Inquiry ${escapeHtml(catering.reference)}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#fff5fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2d1424;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background-color:#ffffff;border:1px solid #f4c6de;">
      <tr>
        <td style="background-color:#ff6fb8;padding:24px 28px;color:#ffffff;">
          <div style="font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;opacity:0.95;">
            Taco Queen &middot; Royal Banquet Catering Inquiry
          </div>
          <div style="margin-top:6px;font-size:26px;font-weight:800;">
            Inquiry ${escapeHtml(catering.reference)}
          </div>
          <div style="margin-top:6px;font-size:14px;">
            ${escapeHtml(catering.customerName)}${catering.eventDate ? ` &middot; Event Date: <strong>${escapeHtml(catering.eventDate)}</strong>` : ""}${catering.attendees ? ` &middot; ${catering.attendees} Guests` : ""}
          </div>
        </td>
      </tr>

      <tr>
        <td style="padding:24px 28px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #f4d8e7;">
            <tr>
              <td style="padding:12px 16px;border-bottom:1px solid #f4d8e7;background-color:#fff8fc;font-size:12px;font-weight:700;text-transform:uppercase;color:#8c5a75;width:36%;">
                Client Name
              </td>
              <td style="padding:12px 16px;border-bottom:1px solid #f4d8e7;font-size:14px;font-weight:700;color:#2d1424;">
                ${escapeHtml(catering.customerName)}
              </td>
            </tr>
            <tr>
              <td style="padding:12px 16px;border-bottom:1px solid #f4d8e7;background-color:#fff8fc;font-size:12px;font-weight:700;text-transform:uppercase;color:#8c5a75;">
                Email
              </td>
              <td style="padding:12px 16px;border-bottom:1px solid #f4d8e7;font-size:14px;color:#2d1424;">
                <a href="mailto:${escapeHtml(catering.customerEmail)}" style="color:#e6529d;text-decoration:none;">${escapeHtml(catering.customerEmail)}</a>
              </td>
            </tr>
            <tr>
              <td style="padding:12px 16px;border-bottom:1px solid #f4d8e7;background-color:#fff8fc;font-size:12px;font-weight:700;text-transform:uppercase;color:#8c5a75;">
                Phone
              </td>
              <td style="padding:12px 16px;border-bottom:1px solid #f4d8e7;font-size:14px;color:#2d1424;">
                <a href="tel:${escapeHtml(catering.customerPhone.replace(/[^\d+]/g, ""))}" style="color:#e6529d;text-decoration:none;">${escapeHtml(catering.customerPhone)}</a>
              </td>
            </tr>
            ${
              catering.eventDate
                ? `<tr>
                    <td style="padding:12px 16px;border-bottom:1px solid #f4d8e7;background-color:#fff8fc;font-size:12px;font-weight:700;text-transform:uppercase;color:#8c5a75;">
                      Event Date
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #f4d8e7;font-size:14px;font-weight:700;color:#2d1424;">
                      ${escapeHtml(catering.eventDate)}
                    </td>
                  </tr>`
                : ""
            }
            ${
              catering.attendees
                ? `<tr>
                    <td style="padding:12px 16px;border-bottom:1px solid #f4d8e7;background-color:#fff8fc;font-size:12px;font-weight:700;text-transform:uppercase;color:#8c5a75;">
                      Attendees
                    </td>
                    <td style="padding:12px 16px;border-bottom:1px solid #f4d8e7;font-size:14px;color:#2d1424;">
                      ${catering.attendees}
                    </td>
                  </tr>`
                : ""
            }
            ${
              fullAddress
                ? `<tr>
                    <td style="padding:12px 16px;background-color:#fff8fc;font-size:12px;font-weight:700;text-transform:uppercase;color:#8c5a75;">
                      Event Address
                    </td>
                    <td style="padding:12px 16px;font-size:14px;color:#2d1424;">
                      ${escapeHtml(fullAddress)}
                    </td>
                  </tr>`
                : ""
            }
          </table>

          ${
            catering.notes?.trim()
              ? `<div style="margin-top:20px;padding:14px 16px;background-color:#fff8fc;border-left:4px solid #ff6fb8;">
                  <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8c5a75;margin-bottom:4px;">
                    Event Notes
                  </div>
                  <div style="font-size:13px;color:#2d1424;line-height:1.6;">
                    ${escapeHtml(catering.notes.trim())}
                  </div>
                </div>`
              : ""
          }
        </td>
      </tr>

      <tr>
        <td style="background-color:#2d1424;padding:14px 28px;color:#f4d8e7;font-size:12px;text-align:center;">
          Reply directly to this email to respond to ${escapeHtml(catering.customerName)}
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildCustomerCateringHtml(catering: CateringNotificationInput): string {
  const fullAddress = formatEventAddress(catering);

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Catering Inquiry Received ${escapeHtml(catering.reference)}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#fff5fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2d1424;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background-color:#ffffff;border:1px solid #f4c6de;">
      <tr>
        <td style="background-color:#ff6fb8;padding:26px 28px;color:#ffffff;">
          <div style="font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;opacity:0.95;">
            Taco Queen Catering
          </div>
          <div style="margin-top:6px;font-size:26px;font-weight:800;">
            We Received Your Inquiry!
          </div>
          <div style="margin-top:6px;font-size:14px;">
            Reference: <strong>${escapeHtml(catering.reference)}</strong>
          </div>
        </td>
      </tr>

      <tr>
        <td style="padding:24px 28px;">
          <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#2d1424;">
            Hi <strong>${escapeHtml(catering.customerName)}</strong>, thank you for reaching out to Taco Queen to cater your upcoming event! Our catering team is reviewing your request and will contact you shortly with a custom quote.
          </p>

          <div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#2d1424;margin-bottom:10px;">
            Your Event Summary
          </div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #f4d8e7;">
            ${
              catering.eventDate
                ? `<tr>
                    <td style="padding:11px 16px;border-bottom:1px solid #f4d8e7;background-color:#fff8fc;font-size:12px;font-weight:700;text-transform:uppercase;color:#8c5a75;width:36%;">
                      Event Date
                    </td>
                    <td style="padding:11px 16px;border-bottom:1px solid #f4d8e7;font-size:14px;font-weight:700;color:#2d1424;">
                      ${escapeHtml(catering.eventDate)}
                    </td>
                  </tr>`
                : ""
            }
            ${
              catering.attendees
                ? `<tr>
                    <td style="padding:11px 16px;border-bottom:1px solid #f4d8e7;background-color:#fff8fc;font-size:12px;font-weight:700;text-transform:uppercase;color:#8c5a75;">
                      Attendees
                    </td>
                    <td style="padding:11px 16px;border-bottom:1px solid #f4d8e7;font-size:14px;color:#2d1424;">
                      ${catering.attendees}
                    </td>
                  </tr>`
                : ""
            }
            ${
              fullAddress
                ? `<tr>
                    <td style="padding:11px 16px;border-bottom:1px solid #f4d8e7;background-color:#fff8fc;font-size:12px;font-weight:700;text-transform:uppercase;color:#8c5a75;">
                      Event Address
                    </td>
                    <td style="padding:11px 16px;border-bottom:1px solid #f4d8e7;font-size:14px;color:#2d1424;">
                      ${escapeHtml(fullAddress)}
                    </td>
                  </tr>`
                : ""
            }
            <tr>
              <td style="padding:11px 16px;background-color:#fff8fc;font-size:12px;font-weight:700;text-transform:uppercase;color:#8c5a75;">
                Contact Phone
              </td>
              <td style="padding:11px 16px;font-size:14px;color:#2d1424;">
                ${escapeHtml(catering.customerPhone)}
              </td>
            </tr>
          </table>

          ${
            catering.notes?.trim()
              ? `<div style="margin-top:18px;padding:14px 16px;background-color:#fff8fc;border-left:4px solid #ff6fb8;">
                  <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#8c5a75;margin-bottom:4px;">
                    Your Notes
                  </div>
                  <div style="font-size:13px;color:#2d1424;line-height:1.6;">
                    ${escapeHtml(catering.notes.trim())}
                  </div>
                </div>`
              : ""
          }

          <p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#6e4f62;">
            Want to talk right away? Call our catering line directly at
            <a href="tel:${escapeHtml(siteConfig.cateringPhone.replace(/[^\d+]/g, ""))}" style="color:#e6529d;font-weight:700;text-decoration:none;">${escapeHtml(siteConfig.cateringPhone)}</a>
            or reply to this email.
          </p>
        </td>
      </tr>

      <tr>
        <td style="background-color:#2d1424;padding:16px 28px;color:#f4d8e7;font-size:12px;text-align:center;line-height:1.6;">
          <strong>${escapeHtml(siteConfig.name)}</strong> &middot; ${escapeHtml(siteConfig.hours.days)} ${escapeHtml(siteConfig.hours.time)}<br />
          Catering: ${escapeHtml(siteConfig.cateringPhone)} &middot; Taco Stand: ${escapeHtml(siteConfig.tacoStandPhone)}
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildCateringText(
  catering: CateringNotificationInput,
  audience: "admin" | "customer"
): string {
  const fullAddress = formatEventAddress(catering);
  const lines = [
    audience === "admin"
      ? `NEW CATERING INQUIRY — ${catering.reference}`
      : `TACO QUEEN CATERING INQUIRY RECEIVED — ${catering.reference}`,
    `========================================`,
    ...(audience === "customer"
      ? [
          `Hi ${catering.customerName}, thank you for contacting Taco Queen Catering! Our team will reach out shortly with a custom quote.`,
          ``,
        ]
      : [
          `Name: ${catering.customerName}`,
          `Email: ${catering.customerEmail}`,
        ]),
    `Phone: ${catering.customerPhone}`,
    ...(catering.eventDate ? [`Event Date: ${catering.eventDate}`] : []),
    ...(catering.attendees ? [`Attendees: ${catering.attendees}`] : []),
    ...(fullAddress ? [`Event Address: ${fullAddress}`] : []),
    ...(catering.notes?.trim() ? [``, `NOTES:`, catering.notes.trim()] : []),
    ...(audience === "customer"
      ? [
          ``,
          `Need to reach us sooner? Call ${siteConfig.cateringPhone} or reply to this email.`,
        ]
      : []),
  ];

  return lines.join("\n");
}

async function sendViaResend(
  resend: Resend,
  params: {
    from: string;
    to: string;
    replyTo?: string;
    subject: string;
    html: string;
    text: string;
  },
  label: string
): Promise<SendEmailResult> {
  try {
    const { data, error } = await resend.emails.send({
      from: params.from,
      to: [params.to],
      ...(params.replyTo ? { replyTo: params.replyTo } : {}),
      subject: params.subject,
      html: params.html,
      text: params.text,
    });

    if (error) {
      console.error(`[Resend] Failed to send ${label}:`, error);
      return { sent: false, error: error.message };
    }

    return { sent: true, id: data?.id };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unknown Resend email error.";
    console.error(`[Resend] Exception sending ${label}:`, message);
    return { sent: false, error: message };
  }
}

export async function sendOrderEmails(
  order: OrderNotificationInput
): Promise<DualEmailResult> {
  const resend = getResendClient();
  if (!resend) {
    console.warn(
      "[Resend] RESEND_API_KEY is not configured; skipping order emails for",
      order.reference
    );
    const missing = { sent: false, error: "RESEND_API_KEY is not configured." };
    return { admin: missing, customer: missing };
  }

  const adminEmail = getAdminEmail();
  const fulfillmentLabel =
    order.fulfillment === "delivery" ? "Delivery" : "Pickup";

  const adminPromise = sendViaResend(
    resend,
    {
      from: getFromAddress("Taco Queen Orders"),
      to: adminEmail,
      replyTo: order.customerEmail,
      subject: `New Taco Queen Order ${order.reference} — ${formatMoney(order.total)} (${fulfillmentLabel})`,
      html: buildAdminOrderHtml(order),
      text: buildOrderText(order, "admin"),
    },
    `admin order email (${order.reference})`
  );

  const customerPromise = order.customerEmail
    ? sendViaResend(
        resend,
        {
          from: getFromAddress("Taco Queen"),
          to: order.customerEmail,
          replyTo: adminEmail,
          subject: `Order Confirmed ${order.reference} — Taco Queen`,
          html: buildCustomerOrderHtml(order),
          text: buildOrderText(order, "customer"),
        },
        `customer order confirmation (${order.reference})`
      )
    : Promise.resolve<SendEmailResult>({
        sent: false,
        error: "Customer email was not provided.",
      });

  const [admin, customer] = await Promise.all([adminPromise, customerPromise]);
  return { admin, customer };
}

export async function sendCateringEmails(
  catering: CateringNotificationInput
): Promise<DualEmailResult> {
  const resend = getResendClient();
  if (!resend) {
    console.warn(
      "[Resend] RESEND_API_KEY is not configured; skipping catering emails for",
      catering.reference
    );
    const missing = { sent: false, error: "RESEND_API_KEY is not configured." };
    return { admin: missing, customer: missing };
  }

  const adminEmail = getAdminEmail();
  const dateSuffix = catering.eventDate ? ` (${catering.eventDate})` : "";

  const adminPromise = sendViaResend(
    resend,
    {
      from: getFromAddress("Taco Queen Catering"),
      to: adminEmail,
      replyTo: catering.customerEmail,
      subject: `New Catering Inquiry ${catering.reference} — ${catering.customerName}${dateSuffix}`,
      html: buildAdminCateringHtml(catering),
      text: buildCateringText(catering, "admin"),
    },
    `admin catering email (${catering.reference})`
  );

  const customerPromise = sendViaResend(
    resend,
    {
      from: getFromAddress("Taco Queen"),
      to: catering.customerEmail,
      replyTo: adminEmail,
      subject: `Catering Inquiry Received ${catering.reference} — Taco Queen`,
      html: buildCustomerCateringHtml(catering),
      text: buildCateringText(catering, "customer"),
    },
    `customer catering confirmation (${catering.reference})`
  );

  const [admin, customer] = await Promise.all([adminPromise, customerPromise]);
  return { admin, customer };
}
