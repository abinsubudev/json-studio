import { useRef } from "react";
import { version } from "../../package.json";
import { Icon } from "./Icon";

const KEYS: [string, string][] = [["/", "Search the tree or map"], ["Ctrl S", "Download the JSON"], ["Ctrl Z", "Undo"], ["Enter", "Edit the chosen value, or open a group"], ["Delete", "Remove the chosen item"], ["Arrow keys", "Move through the tree"]];

export function Footer() {
    const help = useRef<HTMLDialogElement>(null);
    return (
        <footer className="footer">
            <span className="footer-about"><Icon name="info" /><span>JSON Studio v{version}<span className="footer-more"> · Built for developers</span></span></span>
            <a className="footer-link" href="https://github.com/abinsubudev/json-studio" target="_blank" rel="noreferrer">
                <svg className="icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0a8 8 0 0 0-2.5 15.6c.4.1.5-.2.5-.4v-1.5C3.800 14.200 3.300 12.700 3.300 12.700c-.4-.9-.9-1.200-.9-1.200-.7-.5.1-.5.1-.5.8.1 1.200.8 1.200.8.7 1.200 1.900.9 2.300.7.1-.5.3-.9.5-1.100-1.800-.2-3.600-.9-3.600-4 0-.9.3-1.600.8-2.200-.1-.2-.4-1 .1-2.100 0 0 .7-.2 2.200.8a7.700 7.700 0 0 1 4 0c1.500-1 2.200-.8 2.200-.8.4 1.100.2 1.900.1 2.100.5.6.8 1.300.8 2.200 0 3.100-1.900 3.700-3.700 3.900.3.300.6.8.6 1.500v2.200c0 .2.100.5.6.4A8 8 0 0 0 8 0z" /></svg>
                Star on GitHub
            </a>
            <button className="footer-link" type="button" onClick={() => help.current?.showModal()}><Icon name="help" />Help</button>
            <dialog className="help" ref={help} aria-labelledby="help-title" onClick={(event) => { if (event.target === event.currentTarget) help.current?.close(); }}>
                <div className="help-box">
                    <header className="help-head"><h2 id="help-title" className="card-title">Help</h2><button className="icon-button" type="button" aria-label="Close" onClick={() => help.current?.close()}><Icon name="close" /></button></header>
                    <p>Paste an API response in the editor, or drop a .json file anywhere on the page. Everything runs in your browser and nothing is uploaded.</p>
                    <dl className="help-keys">{KEYS.map(([key, about]) => <div key={key} className="help-key"><dt><kbd className="key">{key}</kbd></dt><dd>{about}</dd></div>)}</dl>
                </div>
            </dialog>
        </footer>
    );
}
