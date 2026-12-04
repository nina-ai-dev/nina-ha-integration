// nina: Nina at home, as this integration deploys her: the persona (nina-live's app: her voice, her core, her rules,
// her tasks) and no plugin linked (the user, 2026-12-04: "Home Assistant, its plugin and Nina are three separate parts;
// only the integration brings them together"; "decouple Google and communication"). Each plugin is installed in her
// plugin store and runs as its own process, which she starts and reaches over its MCP: Home Assistant's (her home,
// nina-live app/remotehome.go), Google's (Calendar and Tasks through Google's own MCP servers), the communication
// plugin (her WhatsApp). live/plugins.sh installs them and writes this machine's settings.
//
//	nina -config ~/repo/acasa/live/nina.yaml
package main

import (
	"context"
	"flag"
	stdlog "log"
	"os"
	"os/signal"
	"syscall"

	"github.com/nina-ai-dev/nina-live/app"
	"gopkg.in/yaml.v3"
)

func main() {
	cfgPath := flag.String("config", "~/.config/nina/nina.yaml", "nina.yaml")
	flag.Parse()
	var c app.Config
	b, err := os.ReadFile(app.Expand(*cfgPath))
	if err != nil {
		stdlog.Fatal(err)
	}
	if err := yaml.Unmarshal(b, &c); err != nil {
		stdlog.Fatalf("%s: %v", *cfgPath, err)
	}
	c.Path = *cfgPath // the plugins' old sections are read there
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	backs, err := app.WithHome(ctx, c, app.Backends{}) // her home: the plugin process that brings one (Home Assistant's)
	if err != nil {
		stdlog.Fatal(err)
	}
	if backs.Device == nil { // no home (its plugin off, or Home Assistant away at her start): every command refused, her
		backs.Device = app.NoDevice{} // whole composition runs, as nina-live's own cmd/nina does (it crashed before: no music host)
	}
	if err := app.Run(ctx, c, backs); err != nil {
		stdlog.Fatal(err)
	}
}
