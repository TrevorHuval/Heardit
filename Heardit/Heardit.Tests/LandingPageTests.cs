using System.Net;
using System.Security.Claims;
using Heardit.Controllers;
using Heardit.Services;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Mvc.Razor;
using Microsoft.AspNetCore.Mvc.Rendering;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using NSubstitute;

namespace Heardit.Tests;

public class LandingPageTests
{
    [Fact]
    public async Task Index_AnonymousUser_ReturnsLandingViewWithoutCallingServices()
    {
        var spotify = Substitute.For<ISpotifyService>();
        var reviews = Substitute.For<IReviewService>();
        var profiles = Substitute.For<IProfileService>();
        var listenLater = Substitute.For<IListenLaterService>();

        var controller = new HomeController(spotify, reviews, profiles, listenLater)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity())
                }
            }
        };

        var result = await controller.Index(null);

        var view = Assert.IsType<ViewResult>(result);
        Assert.Equal("Landing", view.ViewName);
        await spotify.DidNotReceiveWithAnyArgs().GetNewReleaseTracksAsync();
        await reviews.DidNotReceiveWithAnyArgs().GetTrendingAsync(default);
        await reviews.DidNotReceiveWithAnyArgs().GetRecentReviewsAsync(default);
        await profiles.DidNotReceiveWithAnyArgs().IsFollowingAnyoneAsync(default!);
    }

    [Theory]
    [InlineData("")]
    [InlineData("/heardit")]
    public async Task Landing_view_renders_marketing_page_and_preserves_path_base(string pathBase)
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions
        {
            ApplicationName = typeof(HomeController).Assembly.GetName().Name
        });
        builder.Services.AddControllersWithViews();
        builder.Services.AddRazorPages();
        await using var app = builder.Build();
        app.MapControllerRoute("default", "{controller=Home}/{action=Index}/{id?}");
        app.MapRazorPages();
        app.Urls.Add("http://127.0.0.1:0");
        await app.StartAsync();

        using var scope = app.Services.CreateScope();
        var context = new DefaultHttpContext { RequestServices = scope.ServiceProvider };
        context.SetEndpoint(new Endpoint(_ => Task.CompletedTask, new EndpointMetadataCollection(), "View rendering"));
        context.Request.PathBase = pathBase;
        context.Request.Path = "/";
        context.User = new ClaimsPrincipal(new ClaimsIdentity());

        var routeData = new RouteData();
        routeData.Values["controller"] = "Home";
        routeData.Values["action"] = "Index";
        var action = new ActionContext(context, routeData, new ActionDescriptor());

        var engine = scope.ServiceProvider.GetRequiredService<IRazorViewEngine>();
        var view = engine.GetView(null, "/Views/Home/Landing.cshtml", true);
        Assert.True(view.Success, string.Join(", ", view.SearchedLocations ?? []));

        using var writer = new StringWriter();
        var data = new ViewDataDictionary(new EmptyModelMetadataProvider(), new ModelStateDictionary());
        var tempData = new TempDataDictionary(context, scope.ServiceProvider.GetRequiredService<ITempDataProvider>());
        await view.View.RenderAsync(new ViewContext(action, view.View, data, tempData, writer, new HtmlHelperOptions()));
        var html = WebUtility.HtmlDecode(writer.ToString());

        Assert.Contains("Rate the songs you play.", html);
        Assert.Contains($"href=\"{pathBase}/Identity/Account/Register\"", html);
        Assert.Contains($"href=\"{pathBase}/Identity/Account/Login\"", html);
        Assert.Contains($"src=\"{pathBase}/js/landing.js", html);
        // The demo uses the app's own 1-10 meter, not a second rating scale.
        Assert.Contains("js-rating-meter", html);
        Assert.Contains("aria-valuemax=\"10\"", html);
        Assert.DoesNotContain("out of 5", html);
        // Search needs an account, so it is not offered to signed-out visitors.
        Assert.DoesNotContain("id=\"searchInput\"", html);
        Assert.DoesNotContain("onclick=", html, StringComparison.OrdinalIgnoreCase);

        await app.StopAsync();
    }
}
