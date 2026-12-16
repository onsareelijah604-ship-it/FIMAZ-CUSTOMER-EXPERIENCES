import "./ReviewPage.css";
import { CheckCircle } from "lucide-react";

export default function ReviewPage() {
  return (
    <main className="review-page">
      <div className="review-card">
        <div className="review-brand">
          <div className="review-logo">F</div>
          <h2>FIMAZ</h2>
          <p>KINYOZI AND COSMETICS</p>
        </div>

        <div className="thank-you">
          <CheckCircle size={55} />
          <h1>Thank You!</h1>
          <p>
            Thank you for choosing FIMAZ.
            We appreciate your support and look
            forward to serving you again.
          </p>
        </div>

        <footer>
          FIMAZ KINYOZI AND COSMETICS
          <br />
          Your Satisfaction, Our Priority.
        </footer>
      </div>
    </main>
  );
}