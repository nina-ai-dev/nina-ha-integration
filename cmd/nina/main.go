// nina: Nina at home, as this integration deploys her: the persona (nina-live's app: her voice, her core, her rules,
// her tasks) with the plugins this machine links. Home Assistant is not one of them (the user, 2026-12-04: "Home
// Assistant, its plugin and Nina are three separate parts; only the integration brings them together"): its plugin
// (nina-ha-plugin, installed in her plugin store) runs as its own process, which she starts before her and reaches
// over its MCP (nina-live app/remotehome.go); Home Assistant runs on its own. Google's and the communication plugin
// are still linked here (to move as Home Assistant's did).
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

	_ "github.com/nina-ai-dev/nina-communication-plugin/binding" // her communication plugin: WhatsApp (registers communication)
	_ "github.com/nina-ai-dev/nina-google-plugin/binding"        // her Google Services plugin (registers google-services)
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
	if err := app.Run(ctx, c, backs); err != nil {
		stdlog.Fatal(err)
	}
}
