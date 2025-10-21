/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./App.{js,jsx,ts,tsx}", "./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary:     "#63B32E", // verde Domingapp (logo)
        primaryDark: "#2A6A1B", // verde oscuro
        primaryLight:"#EAF7DF", // verde claro
      },
    },
  },
  plugins: [],
};
