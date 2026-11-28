import { useCallback, useEffect } from "react";
import { StoreContext } from "./StoreContext";
import { useState } from "react";
import axios from "axios";

const StoreContextProvider = (props) => {
  const [cartItems, setCartItems] = useState({});
  const url = import.meta.env.VITE_API_URL || "http://localhost:4000";
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [error, setError] = useState("");
  const [foodLoaded, setFoodLoaded] = useState(false);

  const [food_list, setFoodList] = useState([]);

  const changeCart = async (itemId, add) => {
    setError("");
    try {
      if (token)
        await axios.post(
          url + "/api/cart/" + (add ? "add" : "remove"),
          { itemId },
          { headers: { token } },
        );
      setCartItems((previous) => ({
        ...previous,
        [itemId]: Math.max(
          0,
          Math.min(99, (previous[itemId] || 0) + (add ? 1 : -1)),
        ),
      }));
    } catch (e) {
      setError(e.response?.data?.message || "Unable to update cart");
    }
  };
  const addToCart = (itemId) => changeCart(itemId, true);
  const removeFromCart = (itemId) => changeCart(itemId, false);

  const getTotalCartAmount = useCallback(() => {
    let totalAmount = 0;
    for (const item in cartItems) {
      if (cartItems[item] > 0) {
        let itemInfo = food_list.find((product) => product._id === item);
        if (itemInfo) totalAmount += itemInfo.price * cartItems[item];
      }
    }
    return totalAmount;
  }, [cartItems, food_list]);

  useEffect(() => {
    let active = true;
    axios
      .get(url + "/api/food/list")
      .then(({ data }) => {
        if (active) setFoodList(data.data);
      })
      .catch(() => {
        if (active)
          setError(
            "Unable to load the catalog. Check that the local API is running.",
          );
      })
      .finally(() => {
        if (active) setFoodLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [url]);
  useEffect(() => {
    let active = true;
    if (!token) {
      setCartItems({});
      return;
    }
    axios
      .post(url + "/api/cart/get", {}, { headers: { token } })
      .then(({ data }) => {
        if (active) setCartItems(data.cartData);
      })
      .catch((e) => {
        if (active) {
          setError(e.response?.data?.message || "Unable to load cart");
          if (e.response?.status === 401) {
            localStorage.removeItem("token");
            setToken("");
          }
        }
      });
    return () => {
      active = false;
    };
  }, [url, token]);

  const contextValue = {
    // Add any state or functions you want to provide to the context
    foodLoaded,
    food_list,
    cartItems,
    setCartItems,
    addToCart,
    removeFromCart,
    getTotalCartAmount,
    url,
    token,
    setToken,
  };

  return (
    <StoreContext.Provider value={contextValue}>
      {error && <p role="alert">{error}</p>}
      {props.children}
    </StoreContext.Provider>
  );
};

export default StoreContextProvider;
