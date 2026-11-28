import React, { useCallback, useContext, useEffect, useState } from "react";
import "./MyOrders.css";
import { StoreContext } from "../../context/StoreContext";
import axios from "axios";
import { assets } from "../../assets/assets";
const MyOrders = () => {
  const { url, token } = useContext(StoreContext);
  const [data, setData] = useState([]);
  const [error, setError] = useState("");
  const fetchOrders = useCallback(async () => {
    try {
      const response = await axios.post(
        url + "/api/order/userorders",
        {},
        { headers: { token } },
      );
      setData(response.data.data);
    } catch {
      setError("Unable to load orders");
    }
  }, [url, token]);
  //whenever we on the myorders page the myeffect function will load up fetchOrders function if token is availabel
  useEffect(() => {
    if (token) {
      fetchOrders();
    }
  }, [token, fetchOrders]);
  return (
    <div className="my-orders">
      <h2>My Orders</h2>
      {error && <p role="alert">{error}</p>}
      <div className="container">
        {data.map((order, index) => {
          return (
            <div key={index} className="my-orders-order">
              <img src={assets.parcel_icon} alt="" />
              <p>
                {order.items.map((item, index) => {
                  if (index === order.items.length - 1) {
                    return item.name + " x " + item.quantity;
                  } else {
                    return item.name + " x " + item.quantity + ", ";
                  }
                })}
              </p>
              <p>₹{Number(order.amount).toFixed(2)}</p>
              <p>Items: {order.items.length}</p>
              <p>
                <span>&#x25cf;</span>
                <b>{order.status}</b>
              </p>
              <button onClick={fetchOrders}>Refresh status</button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MyOrders;
