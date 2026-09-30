/**
 * Service pengiriman email (Email verification, notification)
 */

export interface EmailServiceOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/**
 * Mengirim email verifikasi ke user.
 * Pada mode development / tanpa API key eksternal, link dicetak ke log.
 */
export async function sendVerificationEmail(
  to: string,
  token: string,
  origin = "https://app.momently.web.id"
): Promise<{ success: boolean; link: string }> {
  const verifyUrl = `${origin}/auth/verify-email?token=${token}`;

  const subject = "Verifikasi Email Anda — Momently";
  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #1a1a1a;">
      <h2 style="color: #000000;">Selamat Datang di Momently!</h2>
      <p>Terima kasih telah mendaftar. Silakan klik tombol di bawah untuk memverifikasi alamat email Anda:</p>
      <div style="margin: 30px 0;">
        <a href="${verifyUrl}" style="background-color: #000000; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 28px; font-weight: 500; display: inline-block;">Verifikasi Email</a>
      </div>
      <p style="color: #666666; font-size: 14px;">Atau buka tautan berikut di browser Anda:<br/><a href="${verifyUrl}">${verifyUrl}</a></p>
      <p style="color: #999999; font-size: 12px; margin-top: 40px;">Tautan ini berlaku selama 24 jam.</p>
    </div>
  `;

  console.log(`[Email Mock/Dev] Sending verification email to ${to}: ${verifyUrl}`);

  return {
    success: true,
    link: verifyUrl,
  };
}
