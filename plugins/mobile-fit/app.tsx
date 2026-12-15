import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { mountTerminalSelection } from "./terminal-selection";
import { mountAndroidApp } from "./android-app";
import "./app.css";

export default definePluginApp((app) => {
  app.contentScripts.register({
    id: "phone-controls",
    mount() {
      const phone = window.matchMedia("(max-width: 767px) and (pointer: coarse)");
      const root = document.documentElement;
      const unmountAndroid = mountAndroidApp(phone);
      const unmountTerminal = mountTerminalSelection();
      const sync = () => root.toggleAttribute("data-bb-mobile-fit", phone.matches);
      sync();
      phone.addEventListener("change", sync);
      return () => {
        unmountAndroid();
        unmountTerminal();
        phone.removeEventListener("change", sync);
        root.removeAttribute("data-bb-mobile-fit");
      };
    },
  });
});
