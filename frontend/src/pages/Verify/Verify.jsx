import { useContext, useEffect, useState } from "react";
import "./Verify.css";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { StoreContext } from "../../context/StoreContext";
export default function Verify() {
  const [params] = useSearchParams();
  const { url, token } = useContext(StoreContext);
  const [message, setMessage] = useState("Checking order status...");
  useEffect(() => {
    if (!token) {
      setMessage("Sign in to view this order.");
      return;
    }
    let active = true;
    axios
      .post(
        url + "/api/order/verify",
        { orderId: params.get("orderId") },
        { headers: { token } },
      )
      .then(({ data }) => {
        if (active)
          setMessage(
            data.demo
              ? "Demo order created. No payment was charged or marked paid."
              : data.payment
                ? "Payment verified by the server."
                : "Payment is pending server confirmation. Refresh after the provider webhook arrives.",
          );
      })
      .catch((error) => {
        if (active)
          setMessage(error.response?.data?.message || "Unable to check order");
      });
    return () => {
      active = false;
    };
  }, [params, url, token]);
  return (
    <section className="verify">
      <div>
        <p role="status">{message}</p>
        <Link to="/myorders">View my orders</Link>
      </div>
    </section>
  );
}
