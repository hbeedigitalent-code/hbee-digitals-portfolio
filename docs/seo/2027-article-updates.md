# Article updates for the 2027 website

Articles live in the database, so nothing here is published. Make these changes in **Admin > Insights** after the website is
approved.

The website adds two package links to every article by itself: one near the middle and one at the end. Do not type package links
or prices into an article. The mapping is in `src/lib/site/insight-package.ts`.

## 1. Refreshes

All three articles are still accurate and need no rewriting. They use old names for two services, so the wording no longer
matches the page each link opens.

| Article | Find | Replace with |
|---|---|---|
| `identify-shopify-conversion-friction` | Commerce Experience connects product understanding | Website & Conversion connects product understanding |
| `how-to-build-product-pages-that-answer-buying-questions` | explore Commerce Experience or start a Growth Review | explore Website & Conversion or start a Growth Review |
| `klaviyo-flows-shopify-store-needs-first` | Explore Retention & Growth to see how | Explore Retention & Customer Value to see how |

Two articles outside the guide's list have the same problem:

- `q3-growth-readiness-why-most-ecommerce-stores-struggle-to-scale`: "Commerce Experience" (once), "Retention & Growth" (once)
  and "Digital Systems" as a service name (once).
- `shopify-redesign-vs-optimization`: "Commerce Experience" and "Digital Systems" as service names (twice each).

One article shows "$75", which should appear only on `/growth-support`. In `shipping-delivery-checks-before-black-friday`, change
"Free over $75." to "Free over $60." It is only an example of a delivery message.

The current names are **Website & Conversion**, **Retention & Customer Value** and **Digital Systems & Analytics**.

## 2. New article: break-even ROAS

| Field | Value |
|---|---|
| Slug | `how-to-work-out-break-even-roas` (use exactly this, so it links to the Store Fix Plan) |
| Title | How to Work Out Your Break-Even ROAS Before You Spend More on Ads |
| Search description | Work out the lowest ad return your store can accept before each sale loses money, with a simple formula and a worked example. |
| Excerpt | Before you raise your ad budget, find the return at which a sale stops losing money. Here is the formula, with an example. |
| Featured image | Needed from the owner |

The worked example uses made-up numbers and says so. The article makes no claim about typical results.

---

An ad account can report a good return while the store loses money on every order. The return on ad spend, or ROAS, compares
sales with ad cost. It does not know what the product cost you, what you paid to ship it or how much you gave away in discounts.

Your break-even ROAS fills that gap. It is the lowest return at which a sale covers its own costs. Below it, each order from ads
loses money. Above it, there is something left for the rest of the business.

## The formula

**Break-even ROAS = selling price ÷ what is left after the costs of that order**

What is left means the selling price minus every cost that comes with the order, before you pay for ads. It is often called the
contribution margin.

You can also start from a percentage. If 40% of the price is left after costs, divide 1 by 0.40. Your break-even ROAS is 2.5.

## List the costs that come with each order

Include anything you pay only because someone placed the order:

- The product itself, including the cost of getting it to you
- Packaging
- Shipping that you pay for
- Payment and marketplace fees
- Picking and packing
- An allowance for returns, refunds and damaged items

Leave out costs you pay whether or not the order happens, such as rent, salaries and app subscriptions. They matter, but they
belong in your profit target, not in the break-even figure.

If you charge sales tax or VAT, use the price without it. That money is not yours to keep.

## A worked example

These numbers are made up to show the method. Use your own.

| | Amount |
|---|---|
| Selling price | $60 |
| Product cost | $20 |
| Shipping and packaging | $8 |
| Payment fees | $2 |
| Allowance for returns | $3 |
| **Left before ads** | **$27** |

The break-even ROAS is 60 ÷ 27, which is about **2.2**.

The $27 is useful by itself too. It is the most you can spend on ads to win one order before that order loses money.

## Check what a discount does

A discount comes straight out of what is left. Take 10% off the same product and the price becomes $54. If the costs stay at
$33, only $21 is left.

The break-even ROAS is now 54 ÷ 21, which is about **2.6**. A campaign returning 2.4 was making a little money at full price. With
the discount, it loses money.

Work out the figure again before every offer, free shipping promotion or price change.

## Set a target above break-even

Breaking even on ads does not pay your fixed costs. Decide how much each order should contribute, then take that amount out
before you divide.

In the example, suppose you want $6 from each order. That leaves $21 for ads, so the target is 60 ÷ 21, or about **2.9**.

## When a lower return can make sense

Some stores accept less than break-even on a first order because customers come back. That is reasonable only if you can show it
from your own orders: how many first-time buyers return, how soon, and what is left after costs on those later orders.

If you do not have those numbers yet, treat the first order as the only one.

## Do not rely on one ad report

Ad platforms decide which sales they count, and two platforms can claim the same order. Compare what they report with the orders
in your store.

A simple check is to divide all sales in a period by all ad spend in the same period. If that figure falls while each platform
reports better results, look at your tracking before you raise the budget.

## If your return is below break-even

More budget will not fix it. Look for the cause first:

1. **The numbers are wrong.** Check that purchases are recorded once, with the right value.
2. **The order is too small.** Shipping takes a bigger share of a low-priced order. Bundles or a sensible free shipping threshold
   can help.
3. **The costs are too high.** Review shipping, packaging and discounts.
4. **Visitors don't buy.** If the ads bring suitable people and few of them order, the store may be the problem. See
   [how to identify Shopify conversion friction](/insights/identify-shopify-conversion-friction) and
   [product pages that answer buying questions](/insights/how-to-build-product-pages-that-answer-buying-questions).

## Before you spend more

- Work out what is left on your main products, not just the store average.
- Calculate the break-even ROAS for each one.
- Set a target that leaves something for the business.
- Work both out again for every offer.
- Compare ad reports with real orders.

If your return is close to break-even, small improvements to the store or the order value may help more than a bigger budget.
