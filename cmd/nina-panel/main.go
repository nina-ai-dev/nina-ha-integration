// nina-panel: her screens beside Home Assistant's, on the host (the user, 2026-12-03: Home Assistant in its container,
// Nina's persona in hers, the home's integration outside both). It serves her screens from this checkout
// (ha-ui/www/nina at /nina/: shell.html frames Home Assistant's own dashboards beside her face) and passes everything
// else to her persona's panel in its container (/api: her state, her events, her microphone and voice; /plugins/: her
// plugins' cards), so a change to her screens needs no new image, and the persona's image needs no home.
//
//	nina-panel -listen 0.0.0.0:8772 -nina http://127.0.0.1:8771 -www ~/repo/acasa/ha-ui/www/nina
//
// Her screen is then http://HOST:8772/ (shell.html; Home Assistant framed from HOST:8123).
package main

import (
	"flag"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

func main() {
	listen := flag.String("listen", "127.0.0.1:8772", "where her screens are served")
	nina := flag.String("nina", "http://127.0.0.1:8771", "her persona's panel (the container's port)")
	www := flag.String("www", "", "her screens (default: this checkout's ha-ui/www/nina)")
	flag.Parse()
	dir := *www
	if dir == "" {
		exe, _ := os.Executable()
		dir = filepath.Join(filepath.Dir(exe), "..", "ha-ui", "www", "nina")
	}
	if strings.HasPrefix(dir, "~/") {
		home, _ := os.UserHomeDir()
		dir = filepath.Join(home, dir[2:])
	}
	if _, err := os.Stat(filepath.Join(dir, "shell.html")); err != nil {
		log.Fatalf("no screens at %s (-www)", dir)
	}
	h, err := handler(dir, *nina)
	if err != nil {
		log.Fatal(err)
	}
	log.Printf("her screens %s at http://%s/ (her persona at %s)", dir, *listen, *nina)
	log.Fatal(http.ListenAndServe(*listen, h))
}

// handler: /nina/ from dir (never cached: a change is seen at the next load), / to shell.html, the rest to her persona.
func handler(dir, nina string) (http.Handler, error) {
	u, err := url.Parse(nina)
	if err != nil {
		return nil, err
	}
	px := httputil.NewSingleHostReverseProxy(u)
	px.FlushInterval = -1 // her events stream as they come
	px.ErrorHandler = func(w http.ResponseWriter, r *http.Request, err error) {
		log.Printf("her persona: %s %s: %v", r.Method, r.URL.Path, err)
		http.Error(w, "Nina's persona is not answering", http.StatusBadGateway)
	}
	files := http.StripPrefix("/nina/", http.FileServer(http.Dir(dir)))
	mux := http.NewServeMux()
	mux.HandleFunc("/nina/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache")
		files.ServeHTTP(w, r)
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			http.Redirect(w, r, "/nina/shell.html", http.StatusFound)
			return
		}
		px.ServeHTTP(w, r)
	})
	return mux, nil
}
